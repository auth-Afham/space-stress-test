// The pricing page: plans side by side and a comparison table.
import { current, signInAddress } from "/assets/account.js";
import { element } from "/assets/catalog.js";
import { icon } from "/assets/icons.js";
import { FEATURES, PLANS, priceText } from "/assets/plans-data.js";
import { initSwitcher } from "/assets/tabs.js";

let period = "month";

// Where each plan's button leads depends on whether someone is signed in.
function destination(plan) {
  const user = current();
  if (user && user.plan === plan.id && plan.flow !== "enquiry") return ["Your current plan", "/profile.html#plan"];
  if (plan.flow === "free") {
    return user ? ["Go to your profile", "/profile.html"] : ["Sign up free", "/login.html?tab=register&next=/profile.html"];
  }
  const checkout = `/checkout.html?plan=${plan.id}&period=${period}`;
  const label = plan.flow === "enquiry" ? "Send an enquiry" : `Choose ${plan.name}`;
  return [label, user ? checkout : signInAddress(checkout)];
}

function column(plan) {
  const card = element("article", "", "plan");
  card.id = `plan-${plan.id}`;
  const price = element("p", "", "price");
  const [amount, unit] = priceText(plan, period);
  price.append(amount, element("small", unit));
  const list = element("ul", "", "features");
  for (const feature of FEATURES.filter((item) => item.plans.includes(plan.id))) {
    const item = element("li");
    item.innerHTML = icon("check"); // fixed markup
    item.append(element("span", feature.label));
    if (!feature.ready) item.append(element("span", "Planned", "badge"));
    list.append(item);
  }
  const [label, href] = destination(plan);
  const action = element("a", label, `button${plan.flow === "free" ? "" : " primary"}`);
  action.href = href;
  const heading = element("h2");
  heading.innerHTML = icon(plan.icon); // fixed markup
  heading.append(plan.name);
  card.append(heading, element("p", plan.who, "muted"), price, list, action);
  return card;
}

function drawComparison() {
  const table = element("table");
  const addRow = (cells, tag = "td") => {
    const row = table.insertRow();
    for (const text of cells) row.append(element(tag, text));
  };
  addRow(["Feature", ...PLANS.map((plan) => plan.name)], "th");
  addRow(["Price (illustrative)", ...PLANS.map((plan) => priceText(plan, period)[0])]);
  for (const feature of FEATURES) {
    const mark = feature.ready ? "✔ Yes" : "Planned";
    addRow([feature.label, ...PLANS.map((plan) => (feature.plans.includes(plan.id) ? mark : "–"))]);
  }
  document.getElementById("comparison").replaceChildren(table);
}

function draw() {
  document.getElementById("plan-list").replaceChildren(...PLANS.map(column));
  drawComparison();
}

for (const button of document.querySelectorAll("#billing button")) {
  button.addEventListener("click", () => {
    period = button.dataset.period;
    for (const other of document.querySelectorAll("#billing button")) {
      other.setAttribute("aria-pressed", String(other === button));
    }
    draw();
  });
}
addEventListener("account-changed", draw);
draw();
initSwitcher(document.getElementById("views"));
