import { recordRun } from "/assets/activity.js";
import { LEVELS, codeKey, element, loadChallenges, read, solvedKey, statusOf, write } from "/assets/catalog.js";
import { DOCS } from "/assets/docs.js";
import { icon } from "/assets/icons.js";
import { pageOf, pager } from "/assets/pager.js";
import { confetti } from "/assets/particles.js";
import { paintRange } from "/assets/range.js";
import { enableArrowKeys, selectTab } from "/assets/tabs.js";

const RUN_LIMIT_MS = 10000;
const SLOW_LOAD_MS = 15000; // say that a download is slow
const LOAD_LIMIT_MS = 60000; // explain, and offer to retry
const SLOW_CPU_MS = 200; // the worker's speed test takes about 15 ms normally and about 400 ms without the JIT
const MODE_KEY = "layout-mode";
const NARROW = matchMedia("(max-width: 860px)");
const PICKER_PAGE = 4; // challenges on one page of the picker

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
let drawn = false; // whether this challenge's opening run has happened
let all = []; // every challenge
let counting = false; // whether the visitor asked for the current run (opening runs aren't counted)
let pinned = null; // design A, kept for comparison
let loadTimers = [];
let loadProblem = false; // the message on screen is about loading Python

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
  const short = current === "single" ? "Split" : "Single";
  toggle.innerHTML = icon(current === "single" ? "split" : "single"); // fixed markup
  toggle.append(element("span", short, "label"));
  toggle.title = `Switch to ${short.toLowerCase()} view`;
  toggle.setAttribute("aria-label", toggle.title);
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
  run(false);
}

function stopLoadTimers() {
  loadTimers.forEach(clearTimeout);
}

function loadFailed(detail) {
  stopLoadTimers();
  status.textContent = "Python couldn't load";
  explain("Python couldn't be downloaded. Check your connection or content blocker, then press Retry.", true);
  console.error(detail);
}

function startWorker() {
  ready = false;
  setBusy(false);
  status.textContent = "Loading Python…";
  stopLoadTimers();
  loadTimers = [
    setTimeout(() => {
      status.textContent = "Still downloading Python…";
    }, SLOW_LOAD_MS),
    setTimeout(() => {
      explain(
        `Python is still downloading after ${LOAD_LIMIT_MS / 1000} seconds. Your connection may be slow or interrupted. Wait, or press Retry.`,
        true,
      );
    }, LOAD_LIMIT_MS),
  ];
  worker = new Worker("/assets/runner.worker.js");
  worker.onerror = () => loadFailed("the Python runner could not start");
  worker.onmessage = ({ data }) => {
    if (data.type === "speed") {
      $("#slow-note").hidden = !(data.ms > SLOW_CPU_MS);
    } else if (data.type === "progress") {
      if (!ready) status.textContent = `${data.label} (${data.seconds.toFixed(1)} s)`;
    } else if (data.type === "ready") {
      $("#slow-note").hidden = true;
      // Seconds since the runner started, per step. Open the browser console to see where a slow start went.
      console.info("Python start-up timings (s)", data.timings);
      stopLoadTimers();
      if (loadProblem) explain(null);
      ready = true;
      setBusy(false);
      status.textContent = "Ready";
      firstRun();
    } else if (data.type === "failed") {
      loadFailed(data.error);
    } else {
      clearTimeout(timer);
      setBusy(false);
      status.textContent = "Ready";
      // A reply for a challenge the visitor has since left is dropped.
      if (data.id === challenge.id) render(data);
      if (rerun) {
        rerun = false;
        run(data.id === challenge.id);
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

function run(byVisitor = true) {
  if (!ready || !challenge) return;
  if (busy) {
    rerun = true;
    return;
  }
  counting = byVisitor;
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

// Anything that stops a result is explained under the panels and over the 3D view.
function explain(reason, retry = false) {
  loadProblem = retry;
  $("#retry").hidden = !retry;
  $("#problem").hidden = !reason;
  $("#problem-text").textContent = reason ? `No result: ${reason}` : "";
  $("#view-message").hidden = !reason;
  $("#view-reason").textContent = reason ? reason[0].toUpperCase() + reason.slice(1) : "";
}

function compare() {
  const box = $("#comparison");
  const current = last?.ok ? last.report : null;
  $("#pin").disabled = !current;
  $("#unpin").hidden = !pinned;
  if (!pinned) {
    box.replaceChildren();
    return;
  }
  const outcome = (report) => (report ? (report.passed ? "PASS" : "FAIL") : "No result");
  const names = [...new Set([...Object.keys(pinned.params), ...Object.keys(current?.params ?? {})])];
  const rows = [
    ["Compare", "Design A (pinned)", "Design B (current)"],
    ["Outcome", outcome(pinned), outcome(current)],
    ...names
      .filter((name) => current && pinned.params[name] !== current.params[name])
      .map((name) => [name, String(pinned.params[name]), String(current.params[name])]),
    ...pinned.metrics.map(([label, value]) => [
      label,
      value,
      current?.metrics.find(([other]) => other === label)?.[1] ?? "–",
    ]),
  ];
  box.replaceChildren(table(rows.map((row) => row.map((text) => [text]))));
}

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
    explain(reply.error);
    setVerdict("No result", false);
    results.replaceChildren(element("p", "No result", "verdict fail"), element("p", reply.error));
    compare();
    return;
  }
  explain(null);
  const { report } = reply;
  const text = report.passed ? (report.bonus ? "PASS with bonus" : "PASS") : "FAIL";
  setVerdict(text, report.passed);
  const goals = report.checks.filter((check) => !check.keep).length;
  const rules = report.checks.length - goals;
  const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
  results.replaceChildren(
    element("p", text, `verdict ${report.passed ? "pass" : "fail"}`),
    element("p", `${plural(goals, "goal")} to reach` + (rules ? `, ${plural(rules, "rule")} to keep (the starter design already meets ${rules === 1 ? "it" : "them"}).` : "."), "muted"),
    table(
      report.checks.map((check) => [
        [check.passed ? "✔ Pass" : "✘ Fail", check.passed ? "pass" : "fail"],
        [check.keep ? "Keep" : "Goal", "kind"],
        [check.label],
        [check.value],
      ]),
    ),
    table(report.metrics.map(([label, value]) => [[label], [value]])),
    ...report.notes.map((note) => element("p", note, "muted")),
  );
  if (counting) recordRun(report.passed);
  if (report.bonus && read(solvedKey(challenge.id)) !== "bonus") confetti();
  if (report.passed && read(solvedKey(challenge.id)) !== "bonus") {
    write(solvedKey(challenge.id), report.bonus ? "bonus" : "passed");
  }
  draw(report);
  compare();
  // A queued run means the code has moved on: don't move sliders back to older values.
  if (!rerun) syncControls(report.params);
}

function draw(report) {
  try {
    view?.show(report);
  } catch (error) {
    console.error(error);
    $("#view-message").hidden = false;
    $("#view-reason").textContent = "The 3D drawing failed on this device. The results are still correct.";
  }
}

function answer(question) {
  const docs = docsFor(challenge);
  const lines = [];
  if (question === "simple") {
    lines.push(challenge.simple);
  } else if (question === "limits") {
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

// Newer challenges carry their own notes; beam and rover notes live in docs.js.
const docsFor = (item) => item.docs ?? DOCS[item.kind];

function starterCode({ kind, module, model, starter: values }) {
  const lines = Object.entries(values).map(([name, value]) => `    ${name}=${quote(value)},`);
  return `from solvers.${module} import ${model}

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
    explain(`the slider couldn't find ${name}=… in your code. Edit the value by hand or press Reset.`);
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
    paintRange(input);
    output.textContent = `${input.value} ${control.unit}`;
    input.addEventListener("input", () => {
      output.textContent = `${input.value} ${control.unit}`;
    });
    input.addEventListener("change", () => {
      if (setArgument(control.param, input.value)) run();
    });
    const ends = element("span", "", "ends");
    ends.setAttribute("aria-hidden", "true");
    ends.append(element("span", String(control.min)), element("span", String(control.max)));
    row.append(element("span", control.label), input, output, ends);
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
    paintRange(input);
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
$("#retry").addEventListener("click", () => {
  worker.terminate();
  explain(null);
  startWorker();
});
$("#pin").addEventListener("click", () => {
  if (!last?.ok) return;
  pinned = last.report;
  compare();
});
$("#unpin").addEventListener("click", () => {
  pinned = null;
  compare();
});
const pressed = (button) => $(button).getAttribute("aria-pressed") === "true";
const press = (button, on) => $(button).setAttribute("aria-pressed", String(on));
$("#vibrate").addEventListener("click", () => {
  press("#vibrate", !pressed("#vibrate"));
  view?.setVibrate(pressed("#vibrate"));
});
$("#daylight").addEventListener("click", () => {
  press("#daylight", !pressed("#daylight"));
  view?.setDaylight(pressed("#daylight"));
});
$("#recentre").addEventListener("click", () => view?.recentre());

/* ---------- Start ---------- */

function paragraph(title, text, tag = "p") {
  const block = element("div");
  block.append(element("h2", title), element(tag, text));
  return block;
}

/* ---------- Choosing a challenge ---------- */

const panel = $("#picker-panel");
const pickButton = $("#pick");

let level = ""; // the level shown in the picker; empty means all
let pickerPage = 1;

const inOrder = () => LEVELS.flatMap((name) => all.filter((item) => item.level === name));

function matching() {
  const wanted = $("#picker-search").value.trim().toLowerCase();
  return inOrder().filter((item) => (!level || item.level === level) && `${item.title} ${item.topic} ${item.level}`.toLowerCase().includes(wanted));
}

function openPicker(open) {
  panel.hidden = !open;
  pickButton.setAttribute("aria-expanded", String(open));
  if (!open) return;
  $("#picker-search").value = "";
  level = "";
  // Open on the page holding the current challenge.
  pickerPage = Math.floor(Math.max(0, inOrder().findIndex((item) => item.id === challenge?.id)) / PICKER_PAGE) + 1;
  drawLevels();
  listChoices();
  $("#picker-search").focus();
}

function drawLevels() {
  $("#picker-levels").replaceChildren(
    ...["", ...LEVELS].map((name) => {
      const button = element("button", name || "All");
      button.type = "button";
      button.setAttribute("aria-pressed", String(name === level));
      button.addEventListener("click", (event) => {
        event.stopPropagation(); // redrawing removes the button before outside-click checks run
        level = name;
        pickerPage = 1;
        drawLevels();
        listChoices();
        $("#picker-levels [aria-pressed=true]").focus();
      });
      return button;
    }),
  );
}

function choiceFor(item) {
  const choice = element("button", "", "choice");
  choice.type = "button";
  choice.dataset.id = item.id;
  choice.dataset.topic = item.topic;
  if (item.id === challenge?.id) choice.setAttribute("aria-current", "true");
  const picture = element("img");
  Object.assign(picture, { src: `/assets/img/${item.id}.svg`, alt: "", width: 400, height: 240 });
  const words = element("span");
  words.append(element("strong", item.title), element("small", `${item.level} · ${item.topic}`));
  const done = statusOf(item.id);
  const mark = element("span", done.startsWith("Solved") ? (done === "Solved" ? "✔" : "★") : "", "pass");
  mark.title = done;
  choice.append(picture, words, mark);
  choice.addEventListener("click", () => {
    openPicker(false);
    switchTo(item.id);
    pickButton.focus();
  });
  return choice;
}

function listChoices() {
  const view = pageOf(matching(), PICKER_PAGE, pickerPage);
  pickerPage = view.page;
  const count = pager(view, "challenges", (page) => {
    pickerPage = page;
    listChoices();
    $('#picker-list [aria-current="page"]')?.focus();
  });
  $("#picker-list").replaceChildren(
    ...(view.items.length ? [...view.items.map(choiceFor), count] : [element("p", "No challenge matches that search.")]),
  );
}

pickButton.addEventListener("click", () => openPicker(panel.hidden));
$("#picker-search").addEventListener("input", () => {
  pickerPage = 1;
  listChoices();
});
document.addEventListener("click", (event) => {
  if (!panel.hidden && !event.target.closest(".picker")) openPicker(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !panel.hidden) {
    openPicker(false);
    pickButton.focus();
  }
});

function neighbour(step) {
  const ordered = inOrder();
  const index = ordered.findIndex((item) => item.id === challenge?.id);
  return ordered[(index + step + ordered.length) % ordered.length];
}
$("#previous").addEventListener("click", () => switchTo(neighbour(-1).id));
$("#next").addEventListener("click", () => switchTo(neighbour(1).id));

// Change challenge without reloading the page, so Python stays loaded.
function switchTo(id) {
  if (id === challenge?.id) return;
  history.pushState(null, "", `/challenge.html?id=${encodeURIComponent(id)}`);
  openChallenge(id);
}
addEventListener("popstate", () => openChallenge(new URLSearchParams(location.search).get("id") ?? all[0]?.id));

function openChallenge(id) {
  const found = all.find((item) => item.id === id);
  if (!found) {
    $("#title").textContent = "Challenge not found";
    status.textContent = "Pick one with the arrows or the title.";
    return;
  }
  challenge = found;
  last = null;
  pinned = null;
  drawn = false;
  view?.clear();
  if (!loadProblem) explain(null);
  verdict.hidden = true;
  verdict.textContent = "";
  $("#output").hidden = true;
  $("#answer").replaceChildren();
  results.replaceChildren(element("p", "Run your code to see results.", "muted"));
  compare();

  const docs = docsFor(challenge);
  document.title = `${challenge.title} | Space Stress Test`;
  $("#title").textContent = challenge.title;
  $("#goal").textContent = challenge.goal;
  $("#simple").textContent = `In simple words: ${challenge.simple}`;
  $("#simple").hidden = challenge.level !== "Beginner";
  $("#docs").replaceChildren(
    paragraph("In simple words", challenge.simple),
    paragraph("Goal", challenge.goal),
    paragraph("Goals and rules", "The starter design already meets some checks on purpose: they are rules to keep. Fix the goals without breaking them."),
    paragraph("Your code", docs.code),
    paragraph("Formulas", docs.formulas, "pre"),
    paragraph("Limits", docs.limits),
  );
  $("#view-note").textContent = docs.view;
  $("#vibrate").hidden = challenge.kind !== "beam";
  press("#vibrate", false);
  view?.setVibrate(false);
  starter = starterCode(challenge);
  // Code saved by the first release used a different key.
  const earlier = challenge.id === "bracket-stiffness" ? read("challenge-1-code") : null;
  code.value = read(codeKey(challenge.id)) ?? earlier ?? starter;
  buildSliders();
  for (const button of ["#reset", "#pick", "#previous", "#next"]) $(button).disabled = false;
  setBusy(busy);
  firstRun();
}

async function start() {
  drawPanels();
  startWorker();
  all = await loadChallenges();
  openChallenge(new URLSearchParams(location.search).get("id") ?? all[0].id);

  // The 3D view loads separately: the challenge still works without it.
  const slowView = setTimeout(() => {
    $("#view-status").textContent = "The 3D view is still downloading. Results work without it; reload the page to retry.";
  }, SLOW_LOAD_MS);
  import("/assets/view.js")
    .then(({ createView }) => {
      view = createView($("#view"));
      clearTimeout(slowView);
      $("#view-status").hidden = true;
      view.setVibrate(pressed("#vibrate"));
      view.setDaylight(pressed("#daylight"));
      $("#recentre").disabled = false;
      if (last?.ok) draw(last.report);
    })
    .catch((error) => {
      console.error(error);
      clearTimeout(slowView);
      $("#view-status").hidden = false;
      $("#view-status").textContent =
        "The 3D view isn't available: this device may lack WebGL, or the 3D library didn't download. Results still work.";
    });
}

start().catch((error) => {
  console.error(error);
  $("#title").textContent = "The challenge couldn't load";
});
