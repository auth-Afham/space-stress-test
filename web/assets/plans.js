// Illustrative plans. The prices are invented for demonstration; nothing can be bought.
import { element } from "/assets/catalog.js";
import { icon } from "/assets/icons.js";
import { initSwitcher } from "/assets/tabs.js";

const MONTHS_CHARGED_PER_YEAR = 10;
const PLANS = [
  { id: "learner", name: "Learner", monthlyRM: 0, who: "Trying things out" },
  { id: "maker", name: "Maker", monthlyRM: 19, who: "Students and hobbyists" },
  { id: "studio", name: "Studio", monthlyRM: 79, who: "Small teams building hardware" },
  { id: "classroom", name: "Classroom", monthlyRM: 199, who: "A teacher and their group" },
];
const ALL = PLANS.map((plan) => plan.id);
const FEATURES = [
  { label: "All browser challenges", ready: true, plans: ALL },
  { label: "Rule-based helper", ready: true, plans: ALL },
  { label: "Profile saved on your device", ready: true, plans: ALL },
  { label: "Share cards", ready: true, plans: ALL },
  { label: "Analysis of uploaded designs", ready: false, plans: ["maker", "studio", "classroom"] },
  { label: "Saved reports on every device", ready: false, plans: ["maker", "studio", "classroom"] },
  { label: "Compare two design revisions", ready: false, plans: ["studio", "classroom"] },
  { label: "Priority in the job queue", ready: false, plans: ["studio"] },
  { label: "Group challenge sets and progress", ready: false, plans: ["classroom"] },
];

let period = "month";

function priceText({ monthlyRM }) {
  if (!monthlyRM) return ["Free", ""];
  return period === "month"
    ? [`RM ${monthlyRM}`, " per month, illustrative"]
    : [`RM ${monthlyRM * MONTHS_CHARGED_PER_YEAR}`, " per year (2 months free), illustrative"];
}

function showView(id) {
  document.querySelector(`#views [data-pane="${id}"]`).click();
}

function panel(plan) {
  const card = element("div", "", "card");
  card.id = `plan-${plan.id}`;
  card.setAttribute("role", "tabpanel");
  const price = element("p", "", "price");
  price.dataset.plan = plan.id;
  const list = element("ul", "", "features");
  for (const feature of FEATURES.filter((item) => item.plans.includes(plan.id))) {
    const item = element("li");
    item.innerHTML = icon("check"); // fixed markup
    item.append(element("span", feature.label));
    if (!feature.ready) item.append(element("span", "Planned", "badge"));
    list.append(item);
  }
  let action;
  if (plan.monthlyRM) {
    action = element("button", "Estimate computing cost");
    action.type = "button";
    action.addEventListener("click", () => showView("estimator"));
  } else {
    action = element("a", "Start a challenge", "button primary");
    action.href = "/challenges.html";
  }
  card.append(element("h2", plan.name), element("p", plan.who, "muted"), price, list, action);
  return card;
}

function showPrices() {
  for (const node of document.querySelectorAll(".price")) {
    const [amount, unit] = priceText(PLANS.find((plan) => plan.id === node.dataset.plan));
    node.replaceChildren(amount, element("small", unit));
  }
  drawComparison();
}

function drawComparison() {
  const table = element("table");
  const addRow = (cells, tag = "td") => {
    const row = table.insertRow();
    for (const text of cells) row.append(element(tag, text));
  };
  addRow(["Feature", ...PLANS.map((plan) => plan.name)], "th");
  addRow(["Price (illustrative)", ...PLANS.map((plan) => priceText(plan)[0])]);
  for (const feature of FEATURES) {
    const mark = feature.ready ? "✔ Yes" : "Planned";
    addRow([feature.label, ...ALL.map((id) => (feature.plans.includes(id) ? mark : "–"))]);
  }
  document.getElementById("comparison").replaceChildren(table);
}

const planTabs = document.getElementById("plan-tabs");
planTabs.replaceChildren(
  ...PLANS.map((plan) => {
    const button = element("button", plan.name);
    button.type = "button";
    button.setAttribute("role", "tab");
    button.dataset.pane = `plan-${plan.id}`;
    return button;
  }),
);
document.getElementById("plan-panels").replaceChildren(...PLANS.map(panel));
for (const button of document.querySelectorAll("#billing button")) {
  button.addEventListener("click", () => {
    period = button.dataset.period;
    for (const other of document.querySelectorAll("#billing button")) {
      other.setAttribute("aria-pressed", String(other === button));
    }
    showPrices();
  });
}
showPrices();
initSwitcher(planTabs);
initSwitcher(document.getElementById("views"));
