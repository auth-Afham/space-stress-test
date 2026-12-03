// The owner's admin page. The server enforces the key; this page only displays and sends data.
import { accordion } from "/assets/accordion.js";
import { element } from "/assets/catalog.js";
import { bars, tiles } from "/assets/charts.js";
import { FLOWS, INTEGRATIONS, OPERATIONS } from "/assets/flows.js";
import { EGG_GUIDE } from "/assets/eggs.js";
import { pagedList } from "/assets/pager.js";
import { POST_TAGS, postCard } from "/assets/post.js";
import { initSwitcher } from "/assets/tabs.js";

const STORE = "admin-key"; // session storage: gone when the tab closes
const $ = (selector) => document.querySelector(selector);
let adminKey = "";
let entries = [];
let leads = [];
let requests = [];
let lastWrite = null;
let pendingKeys = new Map(); // request text -> idempotency key, until it succeeds

const randomKey = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

function showError(text) {
  $("#error").textContent = text;
  $("#error").hidden = !text;
}

class ApiError extends Error {
  constructor(status, text) {
    super(text);
    this.status = status;
  }
}

async function api(path, { method = "GET", body, key } = {}) {
  const headers = { "X-Admin-Key": adminKey };
  if (body) headers["Content-Type"] = "application/json";
  if (key) headers["Idempotency-Key"] = key;
  let response;
  try {
    response = await fetch(`/api/admin${path}`, { method, headers, body: body && JSON.stringify(body), cache: "no-store" });
  } catch {
    throw new ApiError(0, "The server can't be reached. Check that it is running.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = Array.isArray(data?.detail) ? data.detail.map((d) => d.msg).join("; ") : data?.detail;
    throw new ApiError(response.status, `${detail ?? "The request failed"} (HTTP ${response.status})`);
  }
  return data;
}

// A write keeps the same idempotency key until it succeeds, so a retry can't record it twice.
async function send(path, body) {
  const signature = `${path} ${JSON.stringify(body)}`;
  const key = pendingKeys.get(signature) ?? randomKey();
  pendingKeys.set(signature, key);
  const reply = await api(path, { method: "POST", body, key });
  pendingKeys.delete(signature);
  lastWrite = { path, body, key };
  $("#resend").disabled = false;
  $("#message").textContent = reply.replayed
    ? `Already recorded as entry ${reply.entry.seq}: nothing new was written.`
    : `Recorded as entry ${reply.entry.seq}.`;
  return reply;
}

function guard(action) {
  return async (...args) => {
    showError("");
    try {
      await action(...args);
    } catch (problem) {
      console.warn(problem.message);
      showError(problem.message);
      if (problem.status === 401) lock();
    }
  };
}

function table(head, rows) {
  const node = element("table");
  const add = (cells, tag) => {
    const row = node.insertRow();
    for (const cell of cells) {
      const slot = element(tag);
      slot.append(cell instanceof Node ? cell : String(cell ?? ""));
      row.append(slot);
    }
  };
  add(head, "th");
  for (const row of rows) add(row, "td");
  return node;
}

/* ---------- Views ---------- */

async function liveChecks() {
  const checks = [
    ["This server", "/health", "GET"],
    ["Python runtime download", "https://cdn.jsdelivr.net/pyodide/v0.27.7/full/pyodide.js", "HEAD"],
    ["3D library download", "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js", "HEAD"],
  ];
  return Promise.all(
    checks.map(async ([name, url, method]) => {
      const started = performance.now();
      let ok = false;
      try {
        ok = (await fetch(url, { method, cache: "no-store", signal: AbortSignal.timeout(8000) })).ok;
      } catch {
        ok = false;
      }
      return [name, element("span", ok ? "Reachable" : "Not reachable", `badge ${ok ? "pass" : "fail"}`), `${Math.round(performance.now() - started)} ms`];
    }),
  );
}

const showOverview = guard(async () => {
  const [data, system, checks] = await Promise.all([api("/overview"), api("/system"), liveChecks()]);
  const total = data.requests_by_day.reduce((sum, day) => sum + day.total, 0);
  const checksCard = element("div", "", "card scroll");
  checksCard.append(element("h2", "Live checks"), table(["Check", "State", "Time"], checks));
  const chain = element("p", data.ledger.ok ? `Ledger intact: ${data.ledger.entries} entries.` : `Ledger problem: ${data.ledger.problem}.`,
    `card ${data.ledger.ok ? "pass" : "fail"}`);
  const facts = element("div", "", "card scroll");
  facts.append(element("h2", "Server"), table(["Setting", "Value"], [
    ["Python", system.python], ["Ledger storage", system.ledger_storage], ["Local database", `${system.database_kB} kB`],
    ["Report API key", system.report_api_key_set ? "set" : "not set"],
    ["Language model key", system.language_model_key_set ? "set" : "not set"],
  ]));
  $("#overview").replaceChildren(
    tiles([["Requests logged", total], ["Wrong admin keys", data.failed_admin_sign_ins], ["Ledger entries", data.ledger.entries],
      ["Open leads", data.leads.new + data.leads.contacted + data.leads.quoted]]),
    chain, checksCard,
    bars("Leads by status", Object.entries(data.leads)),
    bars("Requests logged per day", data.requests_by_day.map((day) => [day.day, day.total])),
    bars("Errors per day", data.requests_by_day.map((day) => [day.day, day.errors])),
    facts,
  );
});

const ledgerPages = pagedList($("#entries"), {
  perPage: 10,
  label: "ledger entries",
  render: (shown) => table(["No.", "Time (UTC)", "Kind", "Details", "Hash"], shown.map((entry) => [
    entry.seq, entry.time.replace("T", " ").slice(0, 19), entry.kind,
    Object.entries(entry.data).filter(([, v]) => v !== null && v !== "")
      .map(([k, v]) => `${k}: ${String(v).length > 80 ? `${String(v).slice(0, 80)}…` : v}`).join("; "),
    entry.hash.slice(0, 12),
  ])),
});

function drawEntries(reset = false) {
  const words = $("#ledger-search").value.toLowerCase();
  const found = entries.filter((entry) => `${entry.seq} ${entry.kind} ${JSON.stringify(entry.data)}`.toLowerCase().includes(words));
  if (found.length) ledgerPages.show(found, { reset });
  else $("#entries").replaceChildren(element("p", entries.length ? "No entry matches." : "The ledger is empty."));
}

const showLedger = guard(async () => {
  const data = await api("/ledger?limit=500");
  entries = data.entries;
  const check = data.verification;
  const chain = $("#chain");
  chain.className = `card ${check.ok ? "" : "fail"}`;
  chain.replaceChildren(
    element("strong", check.ok ? "Chain verified. " : `Chain broken: ${check.problem}. `),
    element("span", "Latest hash (keep a copy somewhere else): "),
    element("code", check.head),
  );
  drawEntries();
});

const leadPages = pagedList($("#lead-list"), {
  perPage: 6,
  label: "leads",
  render(shown) {
    const list = element("ul", "", "stack");
    list.append(...shown.map(leadCard));
    return list;
  },
});

function leadCard(lead) {
  const item = element("li", "", "card");
  const form = element("form", "", "actions");
  const status = element("select");
  status.name = "status";
  status.setAttribute("aria-label", `Status of ${lead.tracking}`);
  for (const value of ["new", "contacted", "quoted", "won", "lost"]) status.append(new Option(value, value, false, value === lead.status));
  const note = element("input");
  Object.assign(note, { name: "note", maxLength: 200, placeholder: "Note (optional)" });
  note.setAttribute("aria-label", `Note for ${lead.tracking}`);
  form.append(status, note, element("button", "Update"));
  form.addEventListener("submit", guard(async (event) => {
    event.preventDefault();
    await send(`/leads/${encodeURIComponent(lead.tracking)}`, { status: status.value, note: note.value });
    await showLeads();
  }));
  item.append(element("h2", `${lead.tracking} · ${lead.organisation}`),
    element("p", `${lead.source} · ${lead.status} · updated ${lead.updated.slice(0, 10)}`, "muted"), form);
  return item;
}

function drawLeads(reset = false) {
  const words = $("#lead-search").value.toLowerCase();
  const wanted = $("#lead-filter").value;
  const found = leads.filter((lead) => (!wanted || lead.status === wanted) && `${lead.tracking} ${lead.organisation}`.toLowerCase().includes(words));
  if (found.length) leadPages.show(found, { reset });
  else $("#lead-list").replaceChildren(element("p", leads.length ? "No lead matches." : "No leads yet."));
}

const showLeads = guard(async () => {
  leads = (await api("/leads")).leads;
  drawLeads();
});

const showServices = guard(async () => {
  const response = await fetch("/api/status", { cache: "no-store" });
  if (!response.ok) throw new ApiError(response.status, "The service states couldn't load.");
  const { services } = await response.json();
  $("#service-list").replaceChildren(...services.map((service) => {
    const item = element("li", "", "card");
    const form = element("form", "", "actions");
    const status = element("select");
    status.setAttribute("aria-label", `State of ${service.name}`);
    for (const value of ["operational", "degraded", "down", "maintenance"]) status.append(new Option(value, value, false, value === service.status));
    const note = element("input");
    Object.assign(note, { maxLength: 200, value: service.note, placeholder: "Public note (optional)" });
    note.setAttribute("aria-label", `Public note for ${service.name}`);
    form.append(status, note, element("button", "Save"));
    form.addEventListener("submit", guard(async (event) => {
      event.preventDefault();
      await send(`/services/${service.id}`, { status: status.value, note: note.value });
      await showServices();
    }));
    item.append(element("h2", service.name), form);
    return item;
  }));
});

const requestPages = pagedList($("#requests"), {
  perPage: 15,
  label: "requests",
  render: (shown) => table(["Time (UTC)", "Method", "Path", "Result", "ms"], shown.map((r) => [r.time.replace("T", " ").slice(0, 19), r.method, r.path, r.status, r.ms])),
});

function drawRequests(reset = false) {
  const words = $("#log-search").value.toLowerCase();
  const found = requests.filter((r) => r.path.toLowerCase().includes(words));
  if (found.length) requestPages.show(found, { reset });
  else $("#requests").replaceChildren(element("p", "No matching requests."));
}

const showLogs = guard(async () => {
  requests = (await api(`/logs?limit=500&errors_only=${$("#errors-only").checked}`)).requests;
  drawRequests();
});

/* ---------- Community posts ---------- */

let posts = [];
let editing = null; // the number of the post being changed, or null for a new one
const postForm = $("#post");

const draft = () => ({ title: postForm.elements.title.value, body: postForm.elements.body.value, tag: postForm.elements.tag.value });

function preview() {
  $("#post-count").textContent = postForm.elements.body.value.length;
  $("#post-preview").replaceChildren(postCard({ ...draft(), published: new Date().toISOString() }, "div"));
}

function edit(post) {
  editing = post?.post ?? null;
  postForm.reset();
  if (post) for (const name of ["title", "body", "tag"]) postForm.elements[name].value = post[name];
  $("#post-heading").textContent = post ? `Editing ${post.post} (${post.status})` : "New community update";
  $("#post-new").hidden = !post;
  preview();
}

async function save(path, body) {
  const reply = await send(path, body);
  await showCommunity();
  return reply;
}

const postPages = pagedList($("#post-list"), {
  perPage: 5,
  label: "posts",
  render(shown) {
    const list = element("ul", "", "stack");
    list.append(...shown.map((post) => {
      const item = element("li", "", "card");
      const actions = element("div", "", "actions");
      const button = (text, action) => {
        const node = element("button", text);
        node.type = "button";
        node.addEventListener("click", guard(action));
        actions.append(node);
      };
      button("Edit", async () => {
        edit(post);
        postForm.scrollIntoView({ block: "start" });
        postForm.elements.title.focus({ preventScroll: true });
      });
      const move = (status) => async () => {
        const { title, body, tag } = post;
        await save(`/posts/${post.post}`, { title, body, tag, status });
        if (editing === post.post) edit(null);
      };
      if (post.status === "published") button("Unpublish", move("draft"));
      if (post.status !== "archived") button("Archive", move("archived"));
      item.append(element("h2", post.title),
        element("p", `${post.post} · ${post.status} · ${POST_TAGS[post.tag]} · updated ${post.updated.slice(0, 10)}`, "muted"), actions);
      return item;
    }));
    return list;
  },
});

const showCommunity = guard(async () => {
  posts = (await api("/posts")).posts;
  if (posts.length) postPages.show(posts);
  else $("#post-list").replaceChildren(element("p", "No posts yet. Write your first one above."));
});

postForm.addEventListener("input", preview);
$("#post-new").addEventListener("click", () => edit(null));
postForm.addEventListener("submit", guard(async (event) => {
  event.preventDefault();
  const status = event.submitter?.value ?? "draft";
  const number = editing;
  const reply = await save(number ? `/posts/${number}` : "/posts", { ...draft(), status });
  $("#message").textContent = `${reply.entry.data.post} ${status === "published" ? "published" : "saved as a draft"} (entry ${reply.entry.seq}).`;
  edit(null);
}));
preview();

function showReference() {
  const steps = (list) => {
    const node = element("ol", "", "trace");
    node.append(...list.map((text) => element("li", text)));
    return node;
  };
  const scroll = element("div", "", "scroll");
  scroll.append(table(["Connects to", "Used for", "State"], INTEGRATIONS));
  $("#flows").replaceChildren(
    ...FLOWS.map((flow, index) => accordion(flow.title, steps(flow.steps), { open: index === 0 })),
    accordion("Integrations", scroll, { open: true }),
    accordion("Development and operations", steps(OPERATIONS)),
  );
  $("#eggs").replaceChildren(
    element("p", "Also listed in docs/EASTER_EGGS.md."),
    table(["Egg", "How to activate", "Where", "Difficulty"], EGG_GUIDE.map((egg) => [egg.name, egg.how, egg.where, egg.difficulty])),
  );
}

const VIEWS = { overview: showOverview, ledger: showLedger, community: showCommunity, leads: showLeads, services: showServices, logs: showLogs };

/* ---------- Sign in and out ---------- */

function lock() {
  adminKey = "";
  try {
    sessionStorage.removeItem(STORE);
  } catch {
    // Nothing was stored.
  }
  $("#desk").hidden = true;
  $("#gate").hidden = false;
}

async function unlock(key) {
  adminKey = key;
  await api("/system"); // throws if the key is wrong or admin is off
  try {
    sessionStorage.setItem(STORE, key);
  } catch {
    // The key then lasts until the page is reloaded.
  }
  $("#gate").hidden = true;
  $("#desk").hidden = false;
  $("#views [aria-selected=true]").click();
}

initSwitcher($("#views"));
showReference();
$("#views").addEventListener("click", (event) => {
  const tab = event.target.closest("[role=tab]");
  if (tab && adminKey) VIEWS[tab.dataset.pane]?.();
});
$("#sign-in").addEventListener("submit", guard(async (event) => {
  event.preventDefault();
  const field = event.target.elements.key;
  await unlock(field.value);
  field.value = "";
}));
$("#leave").addEventListener("click", () => {
  lock();
  showError("");
});
$("#note").addEventListener("submit", guard(async (event) => {
  event.preventDefault();
  const { text, corrects } = event.target.elements;
  await send("/ledger", { text: text.value, corrects: corrects.value ? Number(corrects.value) : null });
  event.target.reset();
  await showLedger();
}));
$("#resend").addEventListener("click", guard(async () => {
  const reply = await api(lastWrite.path, { method: "POST", body: lastWrite.body, key: lastWrite.key });
  $("#message").textContent = reply.replayed
    ? `Already recorded as entry ${reply.entry.seq}: nothing new was written.`
    : `Recorded as entry ${reply.entry.seq}.`;
  await showLedger();
}));
$("#lead").addEventListener("submit", guard(async (event) => {
  event.preventDefault();
  const { organisation, source } = event.target.elements;
  const reply = await send("/leads", { organisation: organisation.value, source: source.value });
  $("#message").textContent = `Tracking number ${reply.entry.data.tracking} (entry ${reply.entry.seq}).`;
  event.target.reset();
  await showLeads();
}));
$("#ledger-search").addEventListener("input", () => drawEntries(true));
$("#lead-search").addEventListener("input", () => drawLeads(true));
$("#lead-filter").addEventListener("change", () => drawLeads(true));
$("#log-search").addEventListener("input", () => drawRequests(true));
$("#errors-only").addEventListener("change", showLogs);
$("#refresh").addEventListener("click", showLogs);

let stored = null;
try {
  stored = sessionStorage.getItem(STORE);
} catch {
  stored = null;
}
if (stored) guard(unlock)(stored);
