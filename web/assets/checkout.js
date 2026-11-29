// A SIMULATED checkout. Nothing is sent anywhere and no payment details are collected.
import { AccountError, current, signInAddress, update } from "/assets/account.js";
import { element } from "/assets/catalog.js";
import { findPlan, priceRM, priceText } from "/assets/plans-data.js";

const QR_SECONDS = 120;
const BANKS = ["Demo Bank Satu", "Demo Bank Dua", "Demo Bank Tiga"];
const METHODS = [
  { id: "fpx", name: "FPX", detail: "Pick a bank, then approve on its page" },
  { id: "transfer", name: "Online banking transfer", detail: "Transfer to an account with a reference" },
  { id: "qr", name: "DuitNow QR", detail: "Scan a code with a banking app" },
  { id: "billplz", name: "Billplz", detail: "Pay a bill on a payment gateway's page" },
];

const params = new URLSearchParams(location.search);
const plan = findPlan(params.get("plan"));
const period = params.get("period") === "year" ? "year" : "month";
const stage = document.getElementById("stage");
const order = { method: "fpx", bank: BANKS[0], reference: "", organisation: "" };
let timer;

function newReference() {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return `DEMO-${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

function showError(message) {
  const node = document.getElementById("error");
  node.textContent = message;
  node.hidden = !message;
}

function steps(names, active) {
  document.getElementById("steps").replaceChildren(
    ...names.map((name, index) => {
      const item = element("li", name, index < active ? "done" : "");
      if (index === active) item.setAttribute("aria-current", "step");
      return item;
    }),
  );
}

function button(text, onClick, primary = false) {
  const node = element("button", text, primary ? "primary" : "");
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}

function actions(...nodes) {
  const row = element("div", "", "actions");
  row.append(...nodes);
  return row;
}

function field(labelText, name, options = {}) {
  const label = element("label", labelText);
  const input = element(options.rows ? "textarea" : "input");
  Object.assign(input, { name, ...options });
  label.append(input);
  return label;
}

function render(...nodes) {
  clearInterval(timer);
  showError("");
  stage.replaceChildren(...nodes);
}

const total = () => `RM ${priceRM(plan, period)}`;

function finish(result) {
  const user = current();
  if (!user) return location.assign(signInAddress(location.pathname + location.search));
  const method = METHODS.find((entry) => entry.id === order.method).name;
  const record = {
    id: order.reference, date: new Date().toISOString().slice(0, 10), plan: plan.id,
    amountRM: priceRM(plan, period), method, result,
  };
  const changes = { orders: [...(user.orders ?? []), record].slice(-20) };
  if (result === "Approved (simulated)") Object.assign(changes, { plan: plan.id, period });
  try {
    update(changes);
  } catch (problem) {
    showError(problem instanceof AccountError ? problem.message : "The demo order couldn't be saved.");
    return;
  }
  showResult(record);
}

function showResult(record) {
  steps(["Details", "Method", "Pay", "Result"], 3);
  const approved = record.result === "Approved (simulated)";
  const profile = element("a", "View in your profile", "button primary");
  profile.href = "/profile.html#plan";
  render(
    element("h2", approved ? "Payment approved (simulated)" : "Payment not completed (simulated)"),
    element("p", approved
      ? `You are now on the ${plan.name} demo plan. No money moved.`
      : "Your plan has not changed. You can try again or pick another method."),
    element("p", `Order ${record.id} · ${record.method} · RM ${record.amountRM} · ${record.date}`, "muted"),
    approved ? actions(profile) : actions(button("Try again", showMethods, true), profile),
  );
}

function showDetails() {
  steps(["Details", "Method", "Pay", "Result"], 0);
  const user = current();
  const form = element("form", "", "form");
  const agree = element("label", "", "check");
  const box = element("input");
  Object.assign(box, { type: "checkbox", name: "agree" });
  agree.append(box, element("span", "I understand this is a simulation."));
  form.append(
    field("Name", "name", { value: user.name, readOnly: true }),
    field("Email", "email", { value: user.email, readOnly: true }),
    field("Organisation (optional)", "organisation", { value: order.organisation, maxLength: 60 }),
    agree,
    element("button", "Continue", "primary"),
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!box.checked) return showError("Tick the box to confirm you understand this is a simulation.");
    order.organisation = form.elements.organisation.value.trim();
    showMethods();
  });
  render(element("h2", `${plan.name} plan: ${priceText(plan, period).join("")}`), form);
}

function showMethods() {
  steps(["Details", "Method", "Pay", "Result"], 1);
  const form = element("form", "", "form");
  const group = element("fieldset");
  group.append(element("legend", "Payment method"));
  for (const method of METHODS) {
    const label = element("label", "", "check option");
    const input = element("input");
    Object.assign(input, { type: "radio", name: "method", value: method.id, checked: method.id === order.method });
    const text = element("span");
    text.append(element("strong", method.name), element("small", ` ${method.detail}`));
    label.append(input, text);
    group.append(label);
  }
  const bank = element("label", "Bank (FPX only)");
  const select = element("select");
  select.name = "bank";
  select.append(...BANKS.map((name) => new Option(name, name, false, name === order.bank)));
  bank.append(select);
  const sync = () => {
    bank.hidden = form.elements.method.value !== "fpx";
  };
  form.append(group, bank, actions(button("Back", showDetails), element("button", `Pay ${total()} (simulated)`, "primary")));
  form.addEventListener("change", sync);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    order.method = form.elements.method.value;
    order.bank = select.value;
    order.reference = newReference();
    ({ fpx: showBank, transfer: showTransfer, qr: showCode, billplz: showBill })[order.method]();
  });
  render(element("h2", `Amount: ${total()}`), form);
  sync();
}

function showBank() {
  steps(["Details", "Method", "Pay", "Result"], 2);
  const panel = element("div", "", "bank");
  panel.append(
    element("h2", `${order.bank} (pretend bank page)`),
    element("p", "A real bank would ask you to sign in here. This one never asks for a username or password."),
    element("p", `Pay ${total()} to Space Stress Test (demo). Reference ${order.reference}`),
    actions(
      button("Approve", () => finish("Approved (simulated)"), true),
      button("Decline", () => finish("Declined (simulated)")),
    ),
  );
  render(panel);
}

function showTransfer() {
  steps(["Details", "Method", "Pay", "Result"], 2);
  const table = element("table");
  for (const [name, value] of [
    ["Bank", "Demo Bank Satu (does not exist)"], ["Account number", "DEMO-0000-0000"],
    ["Amount", total()], ["Reference", order.reference],
  ]) {
    const row = table.insertRow();
    row.append(element("th", name), element("td", value));
  }
  render(
    element("h2", "Transfer details (pretend)"),
    element("p", "Do not transfer real money. These details are made up."),
    table,
    actions(
      button("Pretend I've transferred", () => finish("Approved (simulated)"), true),
      button("Cancel", () => finish("Cancelled (simulated)")),
    ),
  );
}

// A picture that only looks like a code: random squares that no scanner can read.
function drawCode(canvas) {
  const context = canvas.getContext("2d");
  const cells = 25;
  const size = canvas.width / cells;
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#111111";
  const noise = crypto.getRandomValues(new Uint8Array(cells * cells));
  noise.forEach((value, index) => {
    if (value % 2) context.fillRect((index % cells) * size, Math.floor(index / cells) * size, size, size);
  });
  context.fillStyle = "#ffffff";
  context.fillRect(0, canvas.height * 0.34, canvas.width, canvas.height * 0.32);
  context.fillStyle = "#b3261e";
  context.textAlign = "center";
  context.font = "700 54px system-ui, sans-serif";
  context.fillText("DEMO", canvas.width / 2, canvas.height * 0.5);
  context.font = "600 20px system-ui, sans-serif";
  context.fillText("Not a real QR code", canvas.width / 2, canvas.height * 0.6);
}

function showCode() {
  steps(["Details", "Method", "Pay", "Result"], 2);
  const canvas = element("canvas", "", "qr");
  canvas.width = canvas.height = 300;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Demonstration picture of a payment code. It cannot be scanned.");
  const clock = element("p", "", "muted");
  const pay = button("Pretend I scanned and paid", () => finish("Approved (simulated)"), true);
  render(
    element("h2", `DuitNow QR (pretend): ${total()}`),
    element("p", `Reference ${order.reference}`),
    canvas,
    clock,
    actions(pay, button("New code", () => {
      order.reference = newReference();
      showCode();
    }), button("Cancel", () => finish("Cancelled (simulated)"))),
  );
  drawCode(canvas);
  const expires = Date.now() + QR_SECONDS * 1000;
  const tick = () => {
    const left = Math.max(0, Math.ceil((expires - Date.now()) / 1000));
    clock.textContent = `This code expires in ${left} seconds.`;
    if (left === 0) {
      clearInterval(timer);
      pay.disabled = true;
      showError("The code expired, so it can't be paid. Press New code to continue.");
    }
  };
  tick();
  timer = setInterval(tick, 1000);
}

// The shape of a hosted-bill gateway: create a bill, send the buyer to it, then learn the result
// from a signed server-to-server callback. Everything here is acted out in the page.
function showBill() {
  steps(["Details", "Method", "Pay", "Result"], 2);
  const created = element("ol", "", "trace");
  created.append(
    element("li", `Server creates bill ${order.reference} for ${total()} (simulated).`),
    element("li", "Server sends the buyer to the bill's page, below."),
  );
  const panel = element("div", "", "bank");
  panel.append(
    element("h2", "Bill page (pretend)"),
    element("p", `Pay ${total()} to Space Stress Test (demo). Nothing here asks for bank or card details.`),
    actions(
      button("Pay this bill", () => showCallback(true), true),
      button("Leave without paying", () => showCallback(false)),
    ),
  );
  render(element("h2", "Billplz-style payment (simulated)"), created, panel);
}

function showCallback(paid) {
  const trace = element("ol", "", "trace");
  trace.append(
    element("li", `Gateway calls the server's callback address: bill ${order.reference}, paid = ${paid} (simulated).`),
    element("li", "Server checks the callback's signature before trusting it (simulated)."),
    element("li", "Server records the result once, using the bill number as its idempotency key."),
    element("li", "Buyer's browser is redirected back. The redirect only shows a message; the callback decides."),
  );
  const again = element("p", "", "muted");
  again.setAttribute("role", "status");
  render(
    element("h2", "What happens behind the page"),
    trace,
    actions(
      button("Deliver the callback again", () => {
        again.textContent = `Ignored: bill ${order.reference} is already recorded, so nothing is charged or granted twice.`;
      }),
      button("Continue to the result", () => finish(paid ? "Approved (simulated)" : "Cancelled (simulated)"), true),
    ),
    again,
    element("p", "Billplz is a payment gateway run by Billplz Sdn Bhd. This imitation is not connected to or endorsed by them; check their documentation before building a real integration.", "muted"),
  );
}

function showEnquiry() {
  steps(["Your group", "Sent (simulated)"], 0);
  const user = current();
  const form = element("form", "", "form");
  form.append(
    field("Contact name", "name", { value: user.name, readOnly: true }),
    field("Email", "email", { value: user.email, readOnly: true }),
    field("School or organisation", "organisation", { maxLength: 60 }),
    field("Number of learners", "learners", { type: "number", min: 1, max: 1000 }),
    field("What would you like to teach? (optional)", "message", { rows: 3, maxLength: 400 }),
    element("button", "Send enquiry (simulated)", "primary"),
  );
  form.noValidate = true;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const organisation = form.elements.organisation.value.trim();
    const learners = Number(form.elements.learners.value);
    if (!organisation) return showError("Enter a school or organisation name.");
    if (!Number.isInteger(learners) || learners < 1 || learners > 1000) {
      return showError("Enter a whole number of learners from 1 to 1000.");
    }
    const entry = { date: new Date().toISOString().slice(0, 10), organisation, learners, message: form.elements.message.value.trim() };
    try {
      update({ enquiries: [...(current().enquiries ?? []), entry].slice(-10) });
    } catch (problem) {
      return showError(problem instanceof AccountError ? problem.message : "The enquiry couldn't be saved.");
    }
    steps(["Your group", "Sent (simulated)"], 1);
    const profile = element("a", "View in your profile", "button primary");
    profile.href = "/profile.html#plan";
    render(
      element("h2", "Enquiry recorded (simulated)"),
      element("p", "Nothing was sent. A real service would email a reply, agree a quote and then send an invoice."),
      actions(profile),
    );
  });
  render(element("h2", "Tell us about your group"), form);
}

if (!current()) {
  location.replace(signInAddress(location.pathname + location.search));
} else if (!plan || plan.flow === "free") {
  location.replace("/pricing.html");
} else {
  document.querySelector("main").hidden = false;
  const title = document.getElementById("title");
  title.append(plan.flow === "enquiry" ? `: ${plan.name} enquiry` : `: ${plan.name}`);
  if (plan.flow === "enquiry") showEnquiry();
  else showDetails();
}
