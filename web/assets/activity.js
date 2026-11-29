// A daily count of runs and passes, kept in this browser, for the statistics charts.
const KEY = "activity";
const KEEP_DAYS = 400;

export function dayKey(date = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function activity() {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return stored && typeof stored === "object" ? stored : {};
  } catch {
    return {};
  }
}

export function recordRun(passed) {
  const all = activity();
  const today = dayKey();
  const day = all[today] ?? { runs: 0, passes: 0 };
  all[today] = { runs: day.runs + 1, passes: day.passes + (passed ? 1 : 0) };
  const kept = Object.fromEntries(Object.entries(all).sort().slice(-KEEP_DAYS));
  try {
    localStorage.setItem(KEY, JSON.stringify(kept));
  } catch {
    // Statistics are optional; blocked storage must not stop a run.
  }
}

// Consecutive days with at least one run, ending today or yesterday.
export function streak(all, today = new Date()) {
  const day = new Date(today);
  if (!all[dayKey(day)]) day.setDate(day.getDate() - 1);
  let count = 0;
  while (all[dayKey(day)]) {
    count += 1;
    day.setDate(day.getDate() - 1);
  }
  return count;
}
