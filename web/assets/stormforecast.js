// The storm forecast page: a calculator for the drag-based model, beside how it did on real events.
import { accordion } from "/assets/accordion.js";
import { element } from "/assets/catalog.js";
import { tiles } from "/assets/charts.js";
import * as model from "/assets/storm-model.js";

const $ = (selector) => document.querySelector(selector);
const SVG = "http://www.w3.org/2000/svg";
const HOUR = 3600 * 1000;
const stamp = (ms) => `${new Date(ms).toISOString().slice(0, 16).replace("T", " ")} UTC`;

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

/* ---------- Calculator ---------- */

function calculate() {
  const form = $("#inputs");
  const result = $("#result");
  if (!form.checkValidity()) {
    result.replaceChildren(element("p", "Enter values inside the ranges shown to see a result.", "muted"));
    return;
  }
  const speed = Number(form.elements.speed.value);
  const wind = Number(form.elements.wind.value);
  const gamma = Number(form.elements.gamma.value) * 1e-7;
  const launched = Date.parse(`${form.elements.launched.value}Z`);
  const seconds = model.transitTime(speed, wind, gamma);
  const range = model.ensemble(speed, wind, gamma);
  const arrival = Number.isNaN(launched) ? null : launched + seconds * 1000;

  result.replaceChildren(
    tiles([
      ["Travel time", `${(seconds / 3600).toFixed(1)} h`],
      ["Speed on arrival", `${model.speedAt(seconds, speed, wind, gamma).toFixed(0)} km/s`],
      ["Range from the spreads", `${range.low.toFixed(0)} to ${range.high.toFixed(0)} h`],
    ]),
    element("p", arrival === null ? "Add the launch time to see an arrival date." : `Estimated arrival: ${stamp(arrival)}, between ${stamp(launched + range.low * HOUR)} and ${stamp(launched + range.high * HOUR)}.`),
    element("p", `The range is the middle 80% of ${range.members.toLocaleString("en")} runs with assumed uncertainties. In the 2024 test below, a range built this way held the real arrival only about half the time, so treat it as too narrow.`, "muted"),
  );
}

async function latestWind() {
  const response = await fetch("/data/spaceweather.json", { cache: "no-cache" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()).wind.at(-1);
}

function startCalculator() {
  const form = $("#inputs");
  form.elements.launched.value = new Date().toISOString().slice(0, 16);
  let touched = false;
  form.elements.wind.addEventListener("input", () => {
    touched = true;
  });
  form.addEventListener("input", calculate);
  form.addEventListener("submit", (event) => event.preventDefault());
  calculate();
  latestWind()
    .then((reading) => {
      if (!reading || touched) return;
      form.elements.wind.value = Math.round(reading.speed_km_s);
      $("#wind-note").textContent = `Filled from the newest NOAA reading (${reading.time.replace("T", " ").slice(0, 16)} UTC).`;
      calculate();
    })
    .catch((error) => console.error(error));
}

/* ---------- How it did on real events ---------- */

function shape(name, attributes, parent) {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  parent?.append(node);
  return node;
}

// Predicted against observed hours. A point on the diagonal would be a perfect forecast.
function scatter(events) {
  const figure = element("figure", "", "chart card");
  figure.append(element("figcaption", "Predicted against observed travel time, hours"));
  const holder = element("div", "", "plot");
  const readout = element("p", "Point at, tap or use the arrow keys to read an event.", "muted");
  const values = events.flatMap((e) => [e.observed_h, e.predicted_h]);
  const low = Math.floor(Math.min(...values) / 20) * 20;
  const high = Math.ceil(Math.max(...values) / 20) * 20;
  const ordered = [...events].sort((a, b) => a.observed_h - b.observed_h);
  let selected = -1;

  const describe = (e) => `${e.date}, ${e.speed_km_s} km/s: observed ${e.observed_h.toFixed(0)} h, predicted ${e.predicted_h.toFixed(0)} h`;

  function draw(width) {
    const side = Math.min(width, 520);
    const pad = { left: 46, right: 12, top: 12, bottom: 38 };
    const x = (v) => pad.left + ((v - low) / (high - low)) * (side - pad.left - pad.right);
    const y = (v) => side - pad.bottom - ((v - low) / (high - low)) * (side - pad.top - pad.bottom);
    const svg = shape("svg", { viewBox: `0 0 ${side} ${side}`, width: side, height: side, role: "img", tabindex: 0 });
    svg.setAttribute("aria-label", `Predicted against observed travel time for ${events.length} events. Use the arrow keys to read them.`);
    for (let tick = low; tick <= high; tick += 20) {
      shape("line", { x1: pad.left, x2: side - pad.right, y1: y(tick), y2: y(tick), class: "grid-line" }, svg);
      shape("text", { x: pad.left - 6, y: y(tick) + 4, "text-anchor": "end" }, svg).textContent = tick;
      shape("text", { x: x(tick), y: side - pad.bottom + 16, "text-anchor": "middle" }, svg).textContent = tick;
    }
    shape("text", { x: (pad.left + side - pad.right) / 2, y: side - 4, "text-anchor": "middle" }, svg).textContent = "Observed (h)";
    shape("text", { x: 12, y: side / 2, "text-anchor": "middle", transform: `rotate(-90 12 ${side / 2})` }, svg).textContent = "Predicted (h)";
    shape("line", { x1: x(low), y1: y(low), x2: x(high), y2: y(high), class: "threshold" }, svg);
    shape("text", { x: x(high) - 4, y: y(high) + 14, "text-anchor": "end" }, svg).textContent = "perfect";
    const dots = ordered.map((e) => shape("circle", { cx: x(e.observed_h), cy: y(e.predicted_h), r: 4.5, class: "mark" }, svg));
    const ring = shape("circle", { r: 8, class: "ring", visibility: "hidden" }, svg);

    const show = (index) => {
      selected = Math.min(ordered.length - 1, Math.max(0, index));
      ring.setAttribute("cx", dots[selected].getAttribute("cx"));
      ring.setAttribute("cy", dots[selected].getAttribute("cy"));
      ring.setAttribute("visibility", "visible");
      readout.textContent = describe(ordered[selected]);
    };
    const point = (event) => {
      const box = svg.getBoundingClientRect();
      const scale = side / box.width;
      const at = [(event.clientX - box.left) * scale, (event.clientY - box.top) * scale];
      const far = ordered.map((e) => Math.hypot(x(e.observed_h) - at[0], y(e.predicted_h) - at[1]));
      show(far.indexOf(Math.min(...far)));
    };
    svg.addEventListener("pointermove", point);
    svg.addEventListener("pointerdown", point);
    svg.addEventListener("keydown", (event) => {
      const next = { ArrowLeft: selected - 1, ArrowRight: selected + 1, Home: 0, End: ordered.length - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      show(next);
    });
    holder.replaceChildren(svg);
    if (selected >= 0) show(selected);
  }

  new ResizeObserver(([entry]) => {
    const width = Math.floor(entry.contentRect.width);
    if (width > 0) draw(Math.max(240, width));
  }).observe(holder);

  figure.append(holder, readout, accordion("Show as a table", table(
    ["CME", "Speed (km/s)", "Observed (h)", "Predicted (h)", "Error (h)"],
    events.map((e) => [e.date, e.speed_km_s, e.observed_h.toFixed(1), e.predicted_h.toFixed(1), (e.predicted_h - e.observed_h).toFixed(1)]),
  )));
  return figure;
}

async function startResults() {
  const response = await fetch("/data/storm_validation.json", { cache: "no-cache" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = await response.json();
  const hours = (value) => `${value.toFixed(1)} h`;
  const spread = (key) => {
    const values = data.events.map((e) => e[key]);
    return `${Math.min(...values).toFixed(0)} to ${Math.max(...values).toFixed(0)} h`;
  };
  const test = data.test_2023;
  $("#verdict-text").textContent = `On ${data.events.length} real events from 2024 the model was wrong by ${hours(data.drag_model.mae_h)} on average, against ${hours(data.always_the_average.mae_h)} for always guessing the average of the other events. On ${test.events} events from 2023 it did worse than guessing: ${hours(test.fixed_wind.mae_h)} against ${hours(test.earlier_average.mae_h)} for the 2024 average. Its 80% range held the real arrival in ${data.inside_80_percent_range} of ${data.events.length} cases. Its predictions only ranged from ${spread("predicted_h")}, while real arrivals took ${spread("observed_h")}, so the dots below lie almost flat.`;
  $("#results").replaceChildren(
    table(["Method", "Average error", "Tendency"], [
      ["This drag model", hours(data.drag_model.mae_h), `${hours(Math.abs(data.drag_model.bias_h))} ${data.drag_model.bias_h > 0 ? "late" : "early"}`],
      ["Always guess the average", hours(data.always_the_average.mae_h), "none"],
      ["Constant speed, no drag", hours(data.constant_speed.mae_h), `${hours(Math.abs(data.constant_speed.bias_h))} ${data.constant_speed.bias_h > 0 ? "late" : "early"}`],
    ]),
    scatter(data.events),
    element("h2", "Does the measured wind help? Tested on 2023"),
    element("p", `The plan was written down before the 2023 events were fetched: give the model the solar-wind speed measured in the 24 hours before each launch. It did not help. The error rose from ${hours(test.fixed_wind.mae_h)} to ${hours(test.measured_wind.mae_h)}. With ${test.events} events the difference could be chance, but there is no sign of an improvement.`),
    table(["Average error", `2023, ${test.events} events`, `2024, ${data.check_2024.events} events`], [
      ["Model with measured wind", hours(test.measured_wind.mae_h), hours(data.check_2024.measured_wind.mae_h)],
      ["Model with a fixed 400 km/s", hours(test.fixed_wind.mae_h), hours(data.check_2024.fixed_wind.mae_h)],
      ["Guess the other year's average", hours(test.earlier_average.mae_h), hours(data.check_2024.earlier_average.mae_h)],
    ]),
  );
}

startCalculator();
startResults().catch((error) => {
  console.error(error);
  $("#verdict-text").textContent = "The test results couldn't load. Reload the page to try again.";
});
