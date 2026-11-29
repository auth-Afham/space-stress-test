// Small charts drawn with HTML: stat tiles, a daily activity grid and horizontal bars.
// One measure per chart, one hue, values readable as text, and a table view for each.
import { accordion } from "/assets/accordion.js";
import { dayKey } from "/assets/activity.js";
import { element } from "/assets/catalog.js";

const RUN_STEPS = [1, 3, 6, 10]; // amounts in a day needed for each shade

function table(head, rows) {
  const node = element("table");
  const add = (cells, tag) => {
    const row = node.insertRow();
    for (const text of cells) row.append(element(tag, String(text)));
  };
  add(head, "th");
  for (const row of rows) add(row, "td");
  const scroll = element("div", "", "scroll");
  scroll.append(node);
  return scroll;
}

export function tiles(items) {
  const row = element("dl", "", "tiles");
  for (const [label, value] of items) {
    const tile = element("div", "", "tile");
    tile.append(element("dt", label), element("dd", String(value)));
    row.append(tile);
  }
  return row;
}

// Weeks as columns, Monday at the top, ending today.
export function activityGrid(all, { weeks = 26, today = new Date(), unit = "runs", title = "Runs per day", steps = RUN_STEPS } = {}) {
  const figure = element("figure", "", "chart card");
  figure.append(element("figcaption", `${title}, last ${weeks} weeks`));
  const grid = element("div", "", "calendar");
  const readout = element("p", "Point at or focus a day to read it.", "muted");
  const start = new Date(today);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7) - (weeks - 1) * 7);
  const rows = [];
  for (const day = new Date(start); day <= today; day.setDate(day.getDate() + 1)) {
    const key = dayKey(day);
    const value = all[key]?.[unit] ?? 0;
    const level = steps.filter((minimum) => value >= minimum).length;
    const cell = element("span", "", "day");
    cell.dataset.level = level;
    const text = `${key}: ${value} ${value === 1 ? unit.slice(0, -1) : unit}`;
    cell.title = text;
    cell.setAttribute("aria-label", text);
    if (value) {
      cell.tabIndex = 0;
      rows.push(unit === "runs" ? [key, value, all[key].passes ?? 0] : [key, value]);
    }
    const show = () => {
      readout.textContent = text;
    };
    cell.addEventListener("pointerenter", show);
    cell.addEventListener("focus", show);
    grid.append(cell);
  }
  const key = element("p", "Fewer ", "calendar-key muted");
  for (let level = 0; level <= steps.length; level += 1) {
    const swatch = element("span", "", "day");
    swatch.dataset.level = level;
    swatch.title = level ? `${steps[level - 1]} or more` : "none";
    key.append(swatch);
  }
  key.append(" More");
  const scroll = element("div", "", "scroll");
  scroll.append(grid);
  figure.append(scroll, key, readout,
    accordion("Show as a table", rows.length
      ? table(unit === "runs" ? ["Day", "Runs", "Passes"] : ["Day", unit[0].toUpperCase() + unit.slice(1)], rows.reverse())
      : element("p", `No ${unit} yet.`)));
  return figure;
}

// rows: [label, value, maximum?]. The bar length is value / maximum (or / the largest value).
export function bars(title, rows) {
  const figure = element("figure", "", "chart card");
  figure.append(element("figcaption", title));
  const largest = Math.max(1, ...rows.map(([, value]) => value));
  const list = element("ul", "", "bars");
  for (const [label, value, maximum] of rows) {
    const text = maximum === undefined ? String(value) : `${value} of ${maximum}`;
    const item = element("li");
    item.title = `${label}: ${text}`;
    const track = element("span", "", "track");
    const bar = element("span", "", "bar-fill");
    bar.style.width = `${(value / ((maximum ?? largest) || 1)) * 100}%`;
    track.append(bar);
    item.append(element("span", label), track, element("span", text, "value"));
    list.append(item);
  }
  figure.append(list);
  return figure;
}
