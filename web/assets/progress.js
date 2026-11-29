// Shows the counts exported from the owner's tracker (tools/sync_review_tracker.py).
import { element } from "/assets/catalog.js";
import { activityGrid, bars, tiles } from "/assets/charts.js";

const $ = (selector) => document.querySelector(selector);
const number = (value) => value.toLocaleString("en");

async function start() {
  const response = await fetch("/data/progress.json", { cache: "no-cache" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const { updated, reading, study } = await response.json();
  $("#updated").textContent = `Figures as of ${updated}. They change when the tracker is synced, not live.`;

  const share = reading.codeLines ? (reading.linesCovered / reading.codeLines) * 100 : 0;
  const days = Object.fromEntries(Object.entries(reading.days).map(([day, lines]) => [day, { lines }]));
  const start = element("p", reading.entries
    ? `${number(reading.entries)} reading sessions logged.`
    : "No reading sessions logged yet. The count starts with the first one.", "card");
  $("#reading").replaceChildren(
    start,
    tiles([
      ["Lines read", number(reading.linesRead)],
      ["Of the code covered", `${share.toFixed(1)}%`],
      ["Day streak", reading.streak],
      ["Files fully read", `${reading.filesRead} of ${reading.codeFiles}`],
    ]),
    activityGrid(days, { unit: "lines", title: "Lines reviewed per day", steps: [1, 50, 100, 200] }),
  );

  $("#study").replaceChildren(
    tiles([
      ["Ideas at my target", `${study.atTarget} of ${study.ideas}`],
      ["Ideas started", study.started],
    ]),
    bars("Ideas at target, by field", study.domains.map((row) => [row.domain, row.atTarget, row.ideas])),
    element("p", "Target: able to describe the idea and calculate it by hand without help. Levels are my own assessment.", "muted"),
  );
}

start().catch((error) => {
  console.error(error);
  $("#updated").textContent = "The figures couldn't load. Reload the page to try again.";
});
