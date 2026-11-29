import { codeKey, element, loadChallenges, read, solvedKey, write } from "/assets/catalog.js";
import { DOCS } from "/assets/docs.js";
import { icon } from "/assets/icons.js";
import { enableArrowKeys, selectTab } from "/assets/tabs.js";

const RUN_LIMIT_MS = 10000;
const MODE_KEY = "layout-mode";
const NARROW = matchMedia("(max-width: 860px)");

const $ = (selector) => document.querySelector(selector);
const code = $("#code");
const runButton = $("#run");
const stopButton = $("#stop");
const status = $("#status");
const verdict = $("#verdict");
const results = $("#results");
const workspace = $(".workspace");

let challenge;
let starter = "";
let worker;
let ready = false;
let busy = false;
let rerun = false;
let timer;
let view = null;
let last = null; // the latest reply from the checker
let drawn = false; // whether the opening run has happened

/* ---------- Panels: two halves with a switcher each, or one panel ---------- */

const panels = { left: "code-pane", right: "view-pane", single: "code-pane" };
const sideOf = (id) => document.getElementById(id).dataset.side;
let preferred = read(MODE_KEY) === "single" ? "single" : "split";

const mode = () => (NARROW.matches ? "single" : preferred);

function drawPanels() {
  const current = mode();
  workspace.dataset.mode = current;
  for (const bar of document.querySelectorAll(".tabbar")) {
    selectTab(bar, current === "single" ? panels.single : panels[bar.dataset.side]);
    // Keep every switcher reachable with the Tab key, even with nothing selected in it.
    if (!bar.querySelector('[tabindex="0"]')) bar.querySelector("[role=tab]").tabIndex = 0;
  }
  for (const pane of document.querySelectorAll(".pane")) {
    pane.hidden = pane.id !== (current === "single" ? panels.single : panels[pane.dataset.side]);
  }
  const toggle = $("#mode");
  const label = current === "single" ? "Switch to split view" : "Switch to single view";
  toggle.innerHTML = icon(current === "single" ? "split" : "single");
  toggle.title = label;
  toggle.setAttribute("aria-label", label);
}

function show(id) {
  panels.single = id;
  panels[sideOf(id)] = id;
  drawPanels();
}

for (const bar of document.querySelectorAll(".tabbar")) enableArrowKeys(bar, show);
$("#mode").addEventListener("click", () => {
  preferred = preferred === "split" ? "single" : "split";
  write(MODE_KEY, preferred);
  drawPanels();
});
NARROW.addEventListener("change", drawPanels);

/* ---------- Running code ---------- */

function setBusy(value) {
  busy = value;
  runButton.disabled = value || !ready || !challenge;
  runButton.hidden = value; // Stop takes Run's place while code is running
  stopButton.hidden = !value;
}

// Run once when the page opens, so the 3D view is not empty.
function firstRun() {
  if (drawn || !ready || !challenge) return;
  drawn = true;
  run();
}

function startWorker() {
  ready = false;
  setBusy(false);
  status.textContent = "Loading Python…";
  worker = new Worker("/assets/runner.worker.js");
  worker.onmessage = ({ data }) => {
    if (data.type === "ready") {
      ready = true;
      setBusy(false);
      status.textContent = "Ready";
      firstRun();
    } else if (data.type === "failed") {
      status.textContent = "Python couldn't load. Check your connection and reload.";
      console.error(data.error);
    } else {
      clearTimeout(timer);
      setBusy(false);
      status.textContent = "Ready";
      render(data);
      if (rerun) {
        rerun = false;
        run();
      }
    }
  };
}

function stop(message) {
  clearTimeout(timer);
  rerun = false;
  worker.terminate();
  render({ ok: false, error: message, output: "" });
  startWorker();
}

function run() {
  if (!ready || !challenge) return;
  if (busy) {
    rerun = true;
    return;
  }
  setBusy(true);
  status.textContent = "Running…";
  timer = setTimeout(
    () => stop(`Stopped after ${RUN_LIMIT_MS / 1000} seconds. Check for an endless loop.`),
    RUN_LIMIT_MS,
  );
  worker.postMessage({ code: code.value, id: challenge.id });
}

// Run from the button or keyboard: also bring the results into view.
function runAndShow() {
  if (!ready || !challenge) return;
  show("results-pane");
  run();
}

/* ---------- Output ---------- */

function table(rows) {
  const node = element("table");
  for (const cells of rows) {
    const row = node.insertRow();
    for (const [text, className] of cells) row.append(element("td", text, className));
  }
  const wrapper = element("div", "", "scroll");
  wrapper.append(node);
  return wrapper;
}

function setVerdict(text, passed) {
  verdict.hidden = false;
  verdict.textContent = text;
  verdict.className = `badge ${passed ? "pass" : "fail"}`;
}

function render(reply) {
  last = reply;
  $("#answer").replaceChildren();
  const output = $("#output");
  output.hidden = !reply.output;
  output.textContent = reply.output ?? "";
  if (!reply.ok) {
    view?.clear();
    setVerdict("No result", false);
    results.replaceChildren(element("p", "No result", "verdict fail"), element("p", reply.error));
    return;
  }
  const { report } = reply;
  const text = report.passed ? (report.bonus ? "PASS with bonus" : "PASS") : "FAIL";
  setVerdict(text, report.passed);
  results.replaceChildren(
    element("p", text, `verdict ${report.passed ? "pass" : "fail"}`),
    table(
      report.checks.map((check) => [
        [check.passed ? "✔ Pass" : "✘ Fail", check.passed ? "pass" : "fail"],
        [check.label],
        [check.value],
      ]),
    ),
    table(report.metrics.map(([label, value]) => [[label], [value]])),
    ...report.notes.map((note) => element("p", note, "muted")),
  );
  if (report.passed && read(solvedKey(challenge.id)) !== "bonus") {
    write(solvedKey(challenge.id), report.bonus ? "bonus" : "passed");
  }
  view?.show(report);
  // A queued run means the code has moved on: don't move sliders back to older values.
  if (!rerun) syncControls(report.params);
}

function answer(question) {
  const docs = DOCS[challenge.kind];
  const lines = [];
  if (question === "limits") {
    lines.push(docs.limits);
  } else if (!last) {
    lines.push("Run your code first, then ask again.");
  } else if (!last.ok) {
    lines.push(`There is no result because: ${last.error}`);
    if (question === "hint") lines.push(`${docs.code} Reset restores the starter code.`);
  } else {
    const failed = last.report.checks.filter((check) => !check.passed);
    if (question === "why") {
      lines.push(
        ...(failed.length
          ? failed.map((check) => `Failed: ${check.label}. Your value is ${check.value}.`)
          : ["Every check passed."]),
      );
    } else if (failed.length) {
      lines.push(failed[0].hint);
    } else if (last.report.bonus) {
      lines.push("You have the bonus. Try another challenge.");
    } else {
      lines.push(`Passed. For the bonus: ${challenge.goal.split("Bonus: ")[1]}`);
    }
  }
  $("#answer").replaceChildren(...lines.map((line) => element("p", line)));
}

for (const button of document.querySelectorAll("[data-ask]")) {
  button.addEventListener("click", () => challenge && answer(button.dataset.ask));
}

/* ---------- Code and sliders ---------- */

const quote = (value) => (typeof value === "string" ? `"${value}"` : value);

function starterCode({ kind, starter: values }) {
  const model = kind === "beam" ? "Beam" : "Rover";
  const lines = Object.entries(values).map(([name, value]) => `    ${name}=${quote(value)},`);
  return `from solvers.${kind} import ${model}

# Change the design until every check passes. The goal is in the Results and Docs panels.
${kind} = ${model}(
${lines.join("\n")}
)
`;
}

// Replace one argument value in the user's code, leaving everything else as written.
function setArgument(name, value) {
  const pattern = new RegExp(`^([^#\\n]*\\b${name}\\s*=\\s*)("[^"\\n]*"|'[^'\\n]*'|[\\d.]+)`, "m");
  if (!pattern.test(code.value)) {
    status.textContent = `Couldn't find ${name}=… in your code. Edit it by hand or press Reset.`;
    return false;
  }
  code.value = code.value.replace(pattern, (_, start) => start + value);
  write(codeKey(challenge.id), code.value);
  return true;
}

function buildSliders() {
  const rows = challenge.controls.map((control) => {
    const row = element("label", "", "slider");
    const input = element("input");
    const output = element("output");
    Object.assign(input, { type: "range", min: control.min, max: control.max, step: control.step });
    input.dataset.param = control.param;
    input.value = challenge.starter[control.param];
    output.textContent = `${input.value} ${control.unit}`;
    input.addEventListener("input", () => {
      output.textContent = `${input.value} ${control.unit}`;
    });
    input.addEventListener("change", () => {
      if (setArgument(control.param, input.value)) run();
    });
    row.append(element("span", control.label), input, output);
    return row;
  });
  if (challenge.kind === "beam") {
    const row = element("label", "", "slider");
    const select = element("select");
    select.id = "material";
    select.append(
      new Option("Aluminium 6061-T6", "aluminium_6061_t6"),
      new Option("Aluminium 7075-T6", "aluminium_7075_t6"),
    );
    select.addEventListener("change", () => {
      if (setArgument("material", `"${select.value}"`)) run();
    });
    row.append(element("span", "Material"), select);
    rows.push(row);
  }
  $("#sliders").replaceChildren(...rows);
}

function syncControls(params) {
  for (const control of challenge.controls) {
    const input = document.querySelector(`[data-param="${control.param}"]`);
    input.value = params[control.param];
    input.nextElementSibling.textContent = `${params[control.param]} ${control.unit}`;
  }
  const material = $("#material");
  if (material) material.value = params.material;
}

let escaped = false;
code.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    runAndShow();
  } else if (event.key === "Tab" && !event.shiftKey && !escaped) {
    event.preventDefault();
    code.setRangeText("    ", code.selectionStart, code.selectionEnd, "end");
    write(codeKey(challenge.id), code.value);
  }
  escaped = event.key === "Escape";
});
code.addEventListener("input", () => challenge && write(codeKey(challenge.id), code.value));

runButton.addEventListener("click", runAndShow);
stopButton.addEventListener("click", () => stop("Stopped."));
$("#reset").addEventListener("click", () => {
  code.value = starter;
  write(codeKey(challenge.id), starter);
  run();
});
$("#vibrate").addEventListener("change", (event) => view?.setVibrate(event.target.checked));

/* ---------- Start ---------- */

function paragraph(title, text, tag = "p") {
  const block = element("div");
  block.append(element("h2", title), element(tag, text));
  return block;
}

async function start() {
  drawPanels();
  startWorker();
  const all = await loadChallenges();
  const asked = new URLSearchParams(location.search).get("id") ?? all[0].id;
  challenge = all.find((item) => item.id === asked);
  if (!challenge) {
    $("#title").textContent = "Challenge not found";
    status.textContent = "Pick one from the challenge list.";
    return;
  }
  const docs = DOCS[challenge.kind];
  document.title = `${challenge.title} | Space Stress Test`;
  $("#title").textContent = challenge.title;
  $("#goal").textContent = challenge.goal;
  $("#docs").replaceChildren(
    paragraph("Goal", challenge.goal),
    paragraph("Your code", docs.code),
    paragraph("Formulas", docs.formulas, "pre"),
    paragraph("Limits", docs.limits),
  );
  $("#view-note").textContent = docs.view;
  $("#vibrate-label").hidden = challenge.kind !== "beam";
  starter = starterCode(challenge);
  // Code saved by the first release used a different key.
  const earlier = challenge.id === "bracket-stiffness" ? read("challenge-1-code") : null;
  code.value = read(codeKey(challenge.id)) ?? earlier ?? starter;
  buildSliders();
  $("#reset").disabled = false;
  setBusy(false);
  firstRun();

  // The 3D view loads separately: the challenge still works without it.
  import("/assets/view.js")
    .then(({ createView }) => {
      view = createView($("#view"));
      view.setVibrate($("#vibrate").checked);
      if (last?.ok) view.show(last.report);
    })
    .catch((error) => {
      console.error(error);
      $("#view").replaceChildren(element("p", "The 3D view isn't available on this device."));
    });
}

start().catch((error) => {
  console.error(error);
  $("#title").textContent = "The challenge couldn't load";
});
