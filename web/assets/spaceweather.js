// Draws the NOAA solar-wind and Kp data written by stormwatch/feed.py. One measure per chart, one hue,
// a readout for pointer and keyboard, and a table view for each.
import { accordion } from "/assets/accordion.js";
import { element } from "/assets/catalog.js";
import { tiles } from "/assets/charts.js";

const $ = (selector) => document.querySelector(selector);
const SVG = "http://www.w3.org/2000/svg";
const HOUR = 3600 * 1000;
const STORM_KP = 5; // NOAA counts Kp 5 and above as a geomagnetic storm
const STALE_HOURS = 12; // two missed refreshes
const HEIGHT = 190;
const PAD = { left: 44, right: 10, top: 10, bottom: 24 };

// NOAA times are UTC without a zone suffix.
const time = (text) => Date.parse(`${text}Z`);
const stamp = (ms) => `${new Date(ms).toISOString().slice(0, 16).replace("T", " ")} UTC`;
const day = (ms) => new Date(ms).toLocaleDateString("en", { day: "numeric", month: "short", timeZone: "UTC" });

function shape(name, attributes, parent) {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  parent?.append(node);
  return node;
}

function ceiling(value) {
  const step = 10 ** Math.floor(Math.log10(value || 1));
  return Math.ceil(value / step) * step;
}

function dataTable(heading, points, format) {
  const node = element("table");
  const add = (cells, tag) => {
    const row = node.insertRow();
    for (const text of cells) row.append(element(tag, text));
  };
  add(["Time", heading], "th");
  for (const point of [...points].reverse()) add([stamp(point.t), format(point.v)], "td");
  const scroll = element("div", "", "scroll");
  scroll.append(node);
  return scroll;
}

// kind "line" breaks the line where hours are missing; kind "columns" draws one column per reading.
function chart({ title, points, kind, unit, max, threshold, format }) {
  const figure = element("figure", "", "chart card");
  figure.append(element("figcaption", title));
  if (!points.length) {
    figure.append(element("p", "No readings yet.", "muted"));
    return figure;
  }
  const holder = element("div", "", "plot");
  const readout = element("p", "", "muted");
  const first = points[0].t;
  const last = points.at(-1).t;
  const top = max ?? ceiling(Math.max(...points.map((p) => p.v)) * 1.05);
  let selected = points.length - 1;
  let move = () => {};

  const describe = (point) => `${stamp(point.t)}: ${format(point.v)}${unit}`;

  function draw(width) {
    const svg = shape("svg", { viewBox: `0 0 ${width} ${HEIGHT}`, width, height: HEIGHT, role: "img", tabindex: 0 });
    svg.setAttribute("aria-label", `${title}. Latest ${describe(points.at(-1))}. Use the arrow keys to read values.`);
    const inner = width - PAD.left - PAD.right;
    const column = kind === "columns" ? Math.max(2, inner / ((last - first) / (3 * HOUR) + 1) - 2) : 0;
    const span = inner - column;
    const x = (t) => PAD.left + column / 2 + (last === first ? span / 2 : ((t - first) / (last - first)) * span);
    const y = (v) => HEIGHT - PAD.bottom - (v / top) * (HEIGHT - PAD.top - PAD.bottom);

    for (const share of [0, 0.5, 1]) {
      shape("line", { x1: PAD.left, x2: width - PAD.right, y1: y(top * share), y2: y(top * share), class: "grid-line" }, svg);
      shape("text", { x: PAD.left - 6, y: y(top * share) + 4, "text-anchor": "end" }, svg).textContent = +(top * share).toFixed(1);
    }
    shape("text", { x: PAD.left, y: HEIGHT - 6 }, svg).textContent = day(first);
    shape("text", { x: width - PAD.right, y: HEIGHT - 6, "text-anchor": "end" }, svg).textContent = day(last);

    if (kind === "columns") {
      for (const point of points) {
        const height = Math.max(1, y(0) - y(point.v));
        shape("rect", { x: x(point.t) - column / 2, y: y(0) - height, width: column, height, rx: 2, class: "mark" }, svg);
      }
    } else {
      let path = "";
      points.forEach((point, index) => {
        const joined = index && point.t - points[index - 1].t <= 1.5 * HOUR;
        path += `${joined ? "L" : "M"}${x(point.t).toFixed(1)},${y(point.v).toFixed(1)}`;
        const alone = !joined && !(points[index + 1]?.t - point.t <= 1.5 * HOUR);
        if (alone) shape("circle", { cx: x(point.t), cy: y(point.v), r: 3, class: "mark" }, svg);
      });
      shape("path", { d: path, class: "series" }, svg);
    }
    if (threshold) {
      shape("line", { x1: PAD.left, x2: width - PAD.right, y1: y(threshold.value), y2: y(threshold.value), class: "threshold" }, svg);
      shape("text", { x: width - PAD.right, y: y(threshold.value) - 4, "text-anchor": "end" }, svg).textContent = threshold.label;
    }
    const cursor = shape("line", { y1: PAD.top, y2: HEIGHT - PAD.bottom, class: "cursor" }, svg);

    move = (index) => {
      selected = Math.min(points.length - 1, Math.max(0, index));
      const point = points[selected];
      cursor.setAttribute("x1", x(point.t));
      cursor.setAttribute("x2", x(point.t));
      readout.textContent = describe(point);
    };
    const point = (event) => {
      const at = event.clientX - svg.getBoundingClientRect().left;
      let best = 0;
      points.forEach((reading, index) => {
        if (Math.abs(x(reading.t) - at) < Math.abs(x(points[best].t) - at)) best = index;
      });
      move(best);
    };
    svg.addEventListener("pointermove", point);
    svg.addEventListener("pointerdown", point); // a tap on a touch screen presses without moving
    svg.addEventListener("keydown", (event) => {
      const next = { ArrowLeft: selected - 1, ArrowRight: selected + 1, Home: 0, End: points.length - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      move(next);
    });
    holder.replaceChildren(svg);
    move(selected);
  }

  new ResizeObserver(([entry]) => {
    const width = Math.floor(entry.contentRect.width);
    if (width > 0) draw(Math.max(260, width));
  }).observe(holder);

  figure.append(holder, readout, accordion("Show as a table", dataTable(title, points, (v) => `${format(v)}${unit}`)));
  return figure;
}

async function start() {
  const response = await fetch("/data/spaceweather.json", { cache: "no-cache" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const { updated, wind, kp } = await response.json();
  if (!updated) {
    $("#updated").textContent = "No readings have been collected yet.";
    return;
  }
  const age = Math.floor((Date.now() - time(updated)) / HOUR);
  const old = age >= STALE_HOURS ? ` That is ${age >= 48 ? `${Math.floor(age / 24)} days` : `${age} hours`} old, so it is not current conditions.` : "";
  $("#updated").textContent = `Newest reading: ${stamp(time(updated))}.${old}`;

  const series = (rows, key) => rows.map((row) => ({ t: time(row.time), v: row[key] }));
  const speed = series(wind, "speed_km_s");
  const density = series(wind, "density_cm3");
  const index = series(kp, "kp");
  const latest = (points, format) => (points.length ? format(points.at(-1).v) : "no data");
  const peak = index.length ? Math.max(...index.map((p) => p.v)) : 0;

  $("#summary").replaceChildren(
    tiles([
      ["Solar wind speed", latest(speed, (v) => `${v.toFixed(0)} km/s`)],
      ["Proton density", latest(density, (v) => `${v.toFixed(1)} /cm³`)],
      ["Latest Kp", latest(index, (v) => v.toFixed(2))],
      ["Highest Kp shown", index.length ? `${peak.toFixed(2)}${peak >= STORM_KP ? " (storm)" : ""}` : "no data"],
    ]),
  );
  $("#charts").replaceChildren(
    chart({ title: "Solar wind speed, hourly mean", points: speed, kind: "line", unit: " km/s", format: (v) => v.toFixed(0) }),
    chart({ title: "Proton density, hourly mean", points: density, kind: "line", unit: " /cm³", format: (v) => v.toFixed(1) }),
    chart({
      title: "Kp index, every 3 hours (0 to 9)", points: index, kind: "columns", unit: "", max: 9,
      threshold: { value: STORM_KP, label: "Storm level (Kp 5)" }, format: (v) => v.toFixed(2),
    }),
  );
}

start().catch((error) => {
  console.error(error);
  $("#updated").textContent = "The readings couldn't load. Reload the page to try again.";
});
