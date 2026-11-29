// Illustrative plans. The prices are invented for demonstration; nothing can be bought.
const MONTHS_CHARGED_PER_YEAR = 10;

export const PLANS = [
  { id: "learner", icon: "book", name: "Learner", monthlyRM: 0, who: "Trying things out", flow: "free" },
  { id: "maker", icon: "bulb", name: "Maker", monthlyRM: 19, who: "Students and hobbyists", flow: "checkout" },
  { id: "studio", icon: "box", name: "Studio", monthlyRM: 79, who: "Small teams building hardware", flow: "checkout" },
  { id: "classroom", icon: "user", name: "Classroom", monthlyRM: 199, who: "A teacher and their group", flow: "enquiry" },
];

const ALL = PLANS.map((plan) => plan.id);
export const FEATURES = [
  { label: "All browser challenges", ready: true, plans: ALL },
  { label: "Rule-based helper and learning matrix", ready: true, plans: ALL },
  { label: "Demo profile on your device", ready: true, plans: ALL },
  { label: "Share cards", ready: true, plans: ALL },
  { label: "Analysis of uploaded designs", ready: false, plans: ["maker", "studio", "classroom"] },
  { label: "Saved reports on every device", ready: false, plans: ["maker", "studio", "classroom"] },
  { label: "Compare uploaded design revisions", ready: false, plans: ["studio", "classroom"] },
  { label: "Priority in the job queue", ready: false, plans: ["studio"] },
  { label: "Group challenge sets and progress", ready: false, plans: ["classroom"] },
];

export const findPlan = (id) => PLANS.find((plan) => plan.id === id);
export const planName = (id) => findPlan(id)?.name ?? "Learner";
export const priceRM = (plan, period) => plan.monthlyRM * (period === "year" ? MONTHS_CHARGED_PER_YEAR : 1);

export function priceText(plan, period) {
  if (!plan.monthlyRM) return ["Free", ""];
  const unit = period === "year" ? " per year (2 months free), illustrative" : " per month, illustrative";
  return [`RM ${priceRM(plan, period)}`, unit];
}
