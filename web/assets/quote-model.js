// The invented pricing behind the mission cover quotation simulation. No page code here, so it can be
// tested in Node. Nothing here comes from a real insurer: every rate is made up, and the unit is
// "SC" (simulation credits) so it can't be mistaken for money.

export const ASSETS = {
  cubesat: { name: "CubeSat", rate: 0.09, value: 200000 },
  observer: { name: "Earth-observation satellite", rate: 0.07, value: 5000000 },
  rover: { name: "Planetary rover", rate: 0.11, value: 3000000 },
  drone: { name: "Mars rotorcraft", rate: 0.14, value: 800000 },
  probe: { name: "Deep-space probe", rate: 0.12, value: 12000000 },
};

export const DESTINATIONS = {
  leo: { name: "Low Earth orbit", factor: 1 },
  geo: { name: "Geostationary orbit", factor: 1.15 },
  moon: { name: "Moon", factor: 1.35 },
  mars: { name: "Mars", factor: 1.7 },
  deep: { name: "Deep space", factor: 2 },
};

export const SAFEGUARDS = {
  tested: { name: "Full vibration and thermal test campaign", factor: 0.85 },
  redundant: { name: "Backup for each critical system", factor: 0.9 },
  shielded: { name: "Radiation shielding", factor: 0.93 },
};

export const COVERS = {
  launch: { name: "Launch", share: 0.55, about: "Loss or damage from lift-off to separation." },
  operations: { name: "In-flight operations", share: 0.45, about: "Failure after separation, for the mission's length." },
  liability: { name: "Third-party liability", share: 0.12, about: "Damage the mission causes to others." },
  ground: { name: "Ground handling", share: 0.06, about: "Damage while stored, tested or moved before launch." },
};

export const TIERS = {
  lean: { name: "Lean", factor: 0.8, excess: 0.15, pays: "Total loss only" },
  standard: { name: "Standard", factor: 1, excess: 0.1, pays: "Total and partial loss" },
  full: { name: "Full", factor: 1.28, excess: 0.05, pays: "Total and partial loss, with a lower excess" },
};

export const SERVICE_FEE = 250;
export const INSTALMENTS = 12;
export const INSTALMENT_CHARGE = 0.04;
export const LIMITS = { value: [10000, 100000000], mass: [0.5, 20000], months: [1, 120] };

const round = (n) => Math.round(n);

// Each problem names the field and says what to fix. An empty list means the answers can be priced.
export function problems(answers) {
  const found = [];
  const add = (field, message) => found.push({ field, message });
  const range = (field, label) => {
    const [low, high] = LIMITS[field];
    const n = Number(answers[field]);
    if (!(n >= low && n <= high)) add(field, `${label}: enter a number from ${low.toLocaleString("en")} to ${high.toLocaleString("en")}.`);
  };
  if (!String(answers.mission ?? "").trim()) add("mission", "Mission name: give your mission a name.");
  if (!ASSETS[answers.asset]) add("asset", "Spacecraft type: choose one.");
  range("value", "Build value");
  range("mass", "Mass");
  if (!DESTINATIONS[answers.destination]) add("destination", "Destination: choose one.");
  range("months", "Mission length");
  if (!["yes", "no"].includes(answers.history)) add("history", "Earlier mission: answer yes or no.");
  if (!(answers.covers ?? []).some((c) => COVERS[c])) add("covers", "Cover: choose at least one.");
  return found;
}

export function quote(answers, tier = "standard") {
  const missing = problems(answers);
  if (missing.length) throw new RangeError(missing[0].message);
  if (!TIERS[tier]) throw new RangeError("unknown plan");
  const asset = ASSETS[answers.asset];
  const value = Number(answers.value);
  const adjustments = [
    [DESTINATIONS[answers.destination].name, DESTINATIONS[answers.destination].factor],
    [`${answers.months} month mission`, 0.8 + 0.2 * Math.sqrt(Number(answers.months) / 12)],
    ...Object.keys(SAFEGUARDS).filter((k) => (answers.safeguards ?? []).includes(k)).map((k) => [SAFEGUARDS[k].name, SAFEGUARDS[k].factor]),
    [answers.history === "yes" ? "Earlier mission flown" : "First mission", answers.history === "yes" ? 0.95 : 1.08],
    [`${TIERS[tier].name} plan`, TIERS[tier].factor],
  ];
  const factor = adjustments.reduce((total, [, f]) => total * f, 1);
  const lines = Object.keys(COVERS)
    .filter((k) => answers.covers.includes(k))
    .map((k) => ({ cover: k, name: COVERS[k].name, amount: round(value * asset.rate * COVERS[k].share * factor) }));
  const premium = lines.reduce((total, line) => total + line.amount, 0) + SERVICE_FEE;
  return {
    tier,
    lines,
    adjustments: adjustments.map(([name, f]) => ({ name, factor: Math.round(f * 100) / 100 })),
    fee: SERVICE_FEE,
    premium,
    monthly: Math.ceil((premium * (1 + INSTALMENT_CHARGE)) / INSTALMENTS),
    excess: round(value * TIERS[tier].excess),
    sumCovered: value,
  };
}

// A readable reference that depends only on the answers and the time, with no personal data in it.
export function reference(prefix, answers, when) {
  const text = JSON.stringify(answers) + when;
  let hash = 2166136261;
  for (const letter of text) hash = Math.imul(hash ^ letter.codePointAt(0), 16777619) >>> 0;
  return `${prefix}-${new Date(when).getUTCFullYear()}-${hash.toString(36).toUpperCase().padStart(7, "0")}`;
}
