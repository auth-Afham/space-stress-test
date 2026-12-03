// The mission cover quotation simulation, from first question to confirmation. Everything stays in this
// browser: nothing is sent anywhere, no one is contacted and no money moves.
import { element } from "/assets/catalog.js";
import * as model from "/assets/quote-model.js";

const KEY = "quote-sim";
const VALID_DAYS = 14;
const STEPS = ["Mission", "Spacecraft", "Journey", "Cover", "Review", "Proposal", "Payment", "Confirmation"];
const FIELDS = [["mission"], ["asset", "value", "mass"], ["destination", "months", "history"], ["covers"]];
const sc = (n) => `SC ${n.toLocaleString("en")}`;
const day = (ms) => new Date(ms).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });

const root = document.querySelector("#quote");
const blank = () => ({ step: 0, answers: { safeguards: [], covers: ["launch", "operations"] }, tier: "standard", method: "bank", order: null });
let state = load();
let saved = true;

function load() {
  try {
    const found = JSON.parse(localStorage.getItem(KEY));
    if (found?.answers) return { ...blank(), ...found };
  } catch {
    /* unreadable or blocked storage: start afresh */
  }
  return blank();
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    saved = true;
  } catch {
    saved = false;
  }
}

// The furthest step the answers allow, so a stale address can't skip ahead.
function furthest() {
  if (state.order) return 8;
  const missing = model.problems(state.answers).map((p) => p.field);
  const blocked = FIELDS.findIndex((fields) => fields.some((f) => missing.includes(f)));
  if (blocked >= 0) return blocked + 1;
  return state.step >= 6 ? 7 : 6;
}

function go(step, push = true) {
  state.step = Math.min(Math.max(0, step), Math.max(1, furthest()));
  if (state.order) state.step = 8;
  else if (state.step > 0) state.furthestSeen = Math.max(state.furthestSeen ?? 0, state.step);
  save();
  if (push) history.pushState({ step: state.step }, "", `#step-${state.step}`);
  render();
  root.querySelector("h2")?.focus();
  root.scrollIntoView({ block: "start" });
}

/* ---------- Small builders ---------- */

function button(label, onClick, kind = "") {
  const node = element("button", label, kind);
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}

function field(label, name, attributes, hint) {
  const wrap = element("label", label);
  const input = document.createElement("input");
  Object.assign(input, { name, value: state.answers[name] ?? "", ...attributes });
  input.addEventListener("input", () => {
    state.answers[name] = input.value;
    save();
  });
  wrap.append(input);
  if (hint) wrap.append(element("small", hint, "muted"));
  return wrap;
}

function choices(legend, name, options, { many = false, hint = "" } = {}) {
  const set = document.createElement("fieldset");
  set.append(element("legend", legend));
  if (hint) set.append(element("p", hint, "muted"));
  for (const [value, label, about] of options) {
    const wrap = element("label", "", "check");
    const input = document.createElement("input");
    input.type = many ? "checkbox" : "radio";
    input.name = name;
    input.value = value;
    input.checked = many ? (state.answers[name] ?? []).includes(value) : state.answers[name] === value;
    input.addEventListener("change", () => {
      if (many) {
        const kept = new Set(state.answers[name] ?? []);
        input.checked ? kept.add(value) : kept.delete(value);
        state.answers[name] = [...kept];
      } else {
        state.answers[name] = value;
        // Suggest a typical value for the chosen spacecraft, without replacing one already typed.
        if (name === "asset" && !state.answers.value) {
          state.answers.value = model.ASSETS[value].value;
          const box = root.querySelector('input[name="value"]');
          if (box) box.value = state.answers.value;
        }
      }
      save();
    });
    const text = element("span", label);
    if (about) text.append(element("small", ` ${about}`, "muted"));
    wrap.append(input, text);
    set.append(wrap);
  }
  return set;
}

function showProblems(found) {
  const box = root.querySelector("#problems");
  box.hidden = !found.length;
  box.replaceChildren(element("strong", "Please fix these first:"));
  const list = element("ul");
  for (const problem of found) list.append(element("li", problem.message));
  box.append(list);
  if (found.length) root.querySelector(`[name="${found[0].field}"]`)?.focus();
}

function next() {
  const here = FIELDS[state.step - 1] ?? [];
  const found = model.problems(state.answers).filter((p) => here.includes(p.field));
  if (found.length) return showProblems(found);
  go(state.step + 1);
}

function nav({ forward = "Next", onForward = next } = {}) {
  const row = element("div", "", "actions");
  row.append(button("Back", () => go(state.step - 1)));
  if (forward) row.append(button(forward, onForward, "primary"));
  return row;
}

function table(rows) {
  const node = element("table");
  for (const cells of rows) {
    const row = node.insertRow();
    for (const text of cells) row.append(element("td", String(text)));
  }
  const scroll = element("div", "", "scroll");
  scroll.append(node);
  return scroll;
}

function download(name, lines) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/plain" }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function answerRows() {
  const a = state.answers;
  return [
    [1, "Mission", a.mission],
    [2, "Spacecraft", model.ASSETS[a.asset]?.name],
    [2, "Build value", sc(Number(a.value))],
    [2, "Mass", `${Number(a.mass).toLocaleString("en")} kg`],
    [3, "Destination", model.DESTINATIONS[a.destination]?.name],
    [3, "Mission length", `${a.months} months`],
    [3, "Flown before", a.history === "yes" ? "Yes" : "No"],
    [3, "Safeguards", a.safeguards.map((k) => model.SAFEGUARDS[k].name).join("; ") || "None"],
    [4, "Cover", a.covers.map((k) => model.COVERS[k].name).join("; ")],
  ];
}

function proposalLines(result, ref) {
  return [
    "MISSION COVER PROPOSAL (SIMULATION ONLY)",
    "This is not insurance, not an offer and not a quotation. Nothing is sold.",
    "",
    `Reference: ${ref}`,
    `Prepared: ${day(state.quotedAt)}    Valid until: ${day(state.quotedAt + VALID_DAYS * 86400000)}`,
    "",
    ...answerRows().map(([, label, value]) => `${label}: ${value}`),
    "",
    `Plan: ${model.TIERS[result.tier].name} (${model.TIERS[result.tier].pays})`,
    ...result.lines.map((line) => `  ${line.name}: ${sc(line.amount)}`),
    `  Service fee: ${sc(result.fee)}`,
    `Total: ${sc(result.premium)}    Or ${model.INSTALMENTS} payments of ${sc(result.monthly)}`,
    `Sum covered: ${sc(result.sumCovered)}    Excess: ${sc(result.excess)}`,
    "",
    "Adjustments applied: " + result.adjustments.map((x) => `${x.name} x${x.factor}`).join(", "),
    "SC means simulation credits. All rates are invented.",
  ];
}

/* ---------- Screens ---------- */

const screens = {
  0: () => [
    element("p", "Plan cover for a made-up space mission and follow the whole journey: questions, a proposal you can change and download, a pretend payment and a confirmation. It takes about three minutes."),
    element("p", `There are ${STEPS.length} steps, and you can go back at any time. Your answers are saved in this browser only.`),
    (() => {
      const row = element("div", "", "actions");
      const resume = state.furthestSeen > 0;
      row.append(button(resume ? "Continue where you left off" : "Start the simulation", () => go(resume ? state.furthestSeen : 1), "primary large"));
      if (resume) row.append(button("Start again", reset));
      return row;
    })(),
  ],
  1: () => [
    field("Mission name", "mission", { type: "text", maxLength: 40, autocomplete: "off", placeholder: "Pip's first flight" }, "Make one up. Don't use your own name or anything personal."),
    nav(),
  ],
  2: () => [
    choices("Spacecraft type", "asset", Object.entries(model.ASSETS).map(([k, v]) => [k, v.name])),
    field("Build value, SC", "value", { type: "number", min: model.LIMITS.value[0], max: model.LIMITS.value[1], inputMode: "numeric" }, "What it would cost to build again. A typical figure is filled in when you pick a type."),
    field("Mass, kg", "mass", { type: "number", min: model.LIMITS.mass[0], max: model.LIMITS.mass[1], step: "any", inputMode: "decimal" }),
    nav(),
  ],
  3: () => [
    choices("Destination", "destination", Object.entries(model.DESTINATIONS).map(([k, v]) => [k, v.name])),
    field("Mission length, months", "months", { type: "number", min: model.LIMITS.months[0], max: model.LIMITS.months[1], inputMode: "numeric" }),
    choices("Has your team flown a mission before?", "history", [["yes", "Yes"], ["no", "No"]]),
    choices("Safeguards", "safeguards", Object.entries(model.SAFEGUARDS).map(([k, v]) => [k, v.name]), { many: true, hint: "Optional. Each one lowers the price." }),
    nav(),
  ],
  4: () => [
    choices("What should be covered?", "covers", Object.entries(model.COVERS).map(([k, v]) => [k, v.name, v.about]), { many: true }),
    nav({ forward: "Review answers" }),
  ],
  5: () => [
    element("p", "Check your answers. Change any of them before the proposal is prepared."),
    (() => {
      const list = element("ul", "", "review");
      for (const [step, label, value] of answerRows()) {
        const item = element("li");
        const change = button("Change", () => go(step));
        change.setAttribute("aria-label", `Change ${label}`);
        item.append(element("strong", label), element("span", value), change);
        list.append(item);
      }
      return list;
    })(),
    nav({ forward: "Prepare my proposal", onForward: () => { state.quotedAt = Date.now(); go(6); } }),
  ],
  6: () => {
    state.quotedAt ??= Date.now();
    const result = model.quote(state.answers, state.tier);
    const ref = model.reference("QT", state.answers, state.quotedAt);
    const plans = element("div", "", "plan-picks");
    plans.setAttribute("role", "group");
    plans.setAttribute("aria-label", "Choose a plan");
    for (const [key, tier] of Object.entries(model.TIERS)) {
      const price = model.quote(state.answers, key);
      const pick = button("", () => { state.tier = key; save(); render(); root.querySelector(`[data-tier="${key}"]`).focus(); }, "plan-pick");
      pick.dataset.tier = key;
      pick.setAttribute("aria-pressed", String(key === state.tier));
      pick.append(element("strong", tier.name), element("span", sc(price.premium)), element("small", `${tier.pays}. Excess ${sc(price.excess)}.`));
      plans.append(pick);
    }
    const extra = element("div", "", "actions");
    extra.append(
      button("Download proposal", () => download(`${ref}.txt`, proposalLines(result, ref))),
      button("Print or save as PDF", () => print()),
      button("Revise answers", () => go(5)),
    );
    return [
      element("p", `Reference ${ref}. Valid until ${day(state.quotedAt + VALID_DAYS * 86400000)}. Simulation only.`, "muted"),
      plans,
      element("h3", `${model.TIERS[state.tier].name} plan: ${sc(result.premium)}`),
      table([...result.lines.map((l) => [l.name, sc(l.amount)]), ["Service fee", sc(result.fee)], ["Total", sc(result.premium)]]),
      element("p", `Sum covered ${sc(result.sumCovered)}, excess ${sc(result.excess)}.`),
      element("p", `How the price was adjusted: ${result.adjustments.map((x) => `${x.name} ×${x.factor}`).join(", ")}.`, "muted"),
      element("h3", "Your answers"),
      table(answerRows().map(([, label, value]) => [label, value])),
      extra,
      nav({ forward: "Accept and continue", onForward: () => go(7) }),
    ];
  },
  7: () => {
    const result = model.quote(state.answers, state.tier);
    const monthly = state.method === "instalments";
    const due = monthly ? result.monthly : result.premium;
    const methods = choices("How would you pay?", "method", [], {});
    for (const [value, label] of [["bank", "Online banking (pretend)"], ["qr", "QR payment (pretend)"], ["instalments", `${model.INSTALMENTS} monthly instalments of ${sc(result.monthly)} (pretend)`]]) {
      const wrap = element("label", "", "check");
      const input = document.createElement("input");
      Object.assign(input, { type: "radio", name: "method", value, checked: state.method === value });
      input.addEventListener("change", () => { state.method = value; save(); render(); root.querySelector(`input[value="${value}"]`).focus(); });
      wrap.append(input, element("span", label));
      methods.append(wrap);
    }
    const agree = element("label", "", "check");
    const tick = document.createElement("input");
    tick.type = "checkbox";
    tick.name = "agree";
    agree.append(tick, element("span", "I understand this is a simulation: nothing is insured and no money moves."));
    const outcome = element("p", "", "problem");
    outcome.hidden = true;
    outcome.setAttribute("role", "alert");
    const pay = (approve) => {
      outcome.hidden = false;
      if (!tick.checked) {
        outcome.textContent = "Tick the box to confirm you understand this is a simulation.";
        return tick.focus();
      }
      if (!approve) {
        outcome.textContent = "Pretend payment declined. Nothing was charged. Choose a method and try again.";
        return;
      }
      const paidAt = Date.now();
      state.order = { paidAt, due, method: state.method, reference: model.reference("MC", state.answers, paidAt) };
      go(8);
    };
    const acts = element("div", "", "actions");
    acts.append(button("Back", () => go(6)), button("Simulate a declined payment", () => pay(false)), button(`Simulate paying ${sc(due)}`, () => pay(true), "primary"));
    return [
      element("p", `Due now: ${sc(due)}${monthly ? `, then ${model.INSTALMENTS - 1} more monthly payments` : ""}. No card, bank or QR details are asked for.`),
      methods, agree, outcome, acts,
    ];
  },
  8: () => {
    const result = model.quote(state.answers, state.tier);
    const { order } = state;
    const certificate = [
      "MISSION COVER CONFIRMATION (SIMULATION ONLY)",
      "This is not an insurance certificate. Nothing is covered.",
      "",
      `Confirmation: ${order.reference}`,
      `Date: ${day(order.paidAt)}`,
      `Pretend payment: ${sc(order.due)}`,
      "",
      ...proposalLines(result, model.reference("QT", state.answers, state.quotedAt)),
    ];
    const acts = element("div", "", "actions");
    acts.append(
      button("Download confirmation", () => download(`${order.reference}.txt`, certificate)),
      button("Print or save as PDF", () => print()),
      button("Start a new quote", reset, "primary"),
    );
    const done = element("p", "", "notice");
    done.append(element("span", `Simulation complete. ${state.answers.mission} is "covered" under confirmation ${order.reference}. Nothing was charged and nothing is insured.`));
    return [
      done,
      table([["Confirmation", order.reference], ["Date", day(order.paidAt)], ["Plan", model.TIERS[state.tier].name], ["Pretend payment", sc(order.due)], ["Sum covered", sc(result.sumCovered)], ["Excess", sc(result.excess)]]),
      acts,
      element("p", "Ready for the engineering side? "),
      Object.assign(element("a", "Test a design in a challenge", "button"), { href: "/challenges.html" }),
    ];
  },
};

function reset() {
  state = blank();
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing to remove */
  }
  history.pushState({ step: 0 }, "", location.pathname);
  render();
  root.querySelector("h2")?.focus();
}

function render() {
  const step = state.step;
  const heading = element("h2", step ? STEPS[step - 1] : "Before you start");
  heading.tabIndex = -1;
  const parts = [];
  if (step) {
    const progress = element("div", "", "quote-progress");
    const bar = document.createElement("progress");
    bar.max = STEPS.length;
    bar.value = step;
    bar.setAttribute("aria-label", "Progress");
    progress.append(element("span", `Step ${step} of ${STEPS.length}`, "muted"), bar);
    parts.push(progress);
  }
  const problems = element("div", "", "problem");
  problems.id = "problems";
  problems.hidden = true;
  problems.setAttribute("role", "alert");
  const form = element("form", "", "form card");
  form.noValidate = true;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (step >= 1 && step <= 4) next();
  });
  // Enter in a text box moves on, like pressing Next.
  form.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target.matches("input:not([type=checkbox], [type=radio])")) form.requestSubmit();
  });
  form.append(problems, ...screens[step]());
  root.replaceChildren(...parts, heading, form);
  if (!saved) root.append(element("p", "This browser won't save your answers, so they will be lost if you leave.", "muted"));
}

addEventListener("popstate", (event) => {
  state.step = event.state?.step ?? 0;
  if (state.step > 0) state.step = Math.min(state.step, furthest());
  if (state.order && state.step > 0) state.step = 8;
  save();
  render();
});

if (state.order) state.step = 8;
else state.step = 0;
history.replaceState({ step: state.step }, "", state.step ? `#step-${state.step}` : location.pathname);
render();
