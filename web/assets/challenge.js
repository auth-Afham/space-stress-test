const STARTER = `from solvers.beam import Beam

# Change the material or cross-section until both checks pass.
# Length and force are fixed by the challenge.
beam = Beam(
    material="aluminium_6061_t6",  # or "aluminium_7075_t6"
    length_mm=200,
    width_mm=20,
    height_mm=4,
    tip_force_N=50,
)
`;
const STORAGE_KEY = "challenge-1-code";
const RUN_LIMIT_MS = 10000;

const $ = (selector) => document.querySelector(selector);
const code = $("#code");
const runButton = $("#run");
const stopButton = $("#stop");
const status = $("#status");
const output = $("#output");
const results = $("#results");
const workspace = $(".workspace");

let worker;
let ready = false;
let busy = false;
let rerun = false;
let timer;
let view = null;

function element(tag, text = "", className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, code.value);
  } catch {
    // Storage can be blocked; the editor still works.
  }
}

function restore() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function setBusy(value) {
  busy = value;
  runButton.disabled = value || !ready;
  stopButton.hidden = !value;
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
    } else if (data.type === "failed") {
      status.textContent = "Python couldn't load. Check your connection and reload the page.";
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
  if (!ready) return;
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
  worker.postMessage({ code: code.value });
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

function render({ ok, report, error, output: printed }) {
  output.hidden = !printed;
  output.textContent = printed ?? "";
  if (!ok) {
    view?.clear();
    results.replaceChildren(element("p", "No result", "verdict fail"), element("p", error));
    return;
  }
  const { results: values, material } = report;
  const verdict = report.passed ? (report.bonus ? "PASS with bonus" : "PASS") : "FAIL";
  results.replaceChildren(
    element("p", verdict, `verdict ${report.passed ? "pass" : "fail"}`),
    table(
      report.checks.map((check) => [
        [check.passed ? "✔ Pass" : "✘ Fail", check.passed ? "pass" : "fail"],
        [check.label],
        [check.value],
      ]),
    ),
    table([
      [["Peak bending stress"], [`${values.max_stress_MPa.toFixed(1)} MPa`]],
      [["Yield strength"], [`${material.yield_strength_MPa} MPa`]],
      [["Tip deflection"], [`${values.tip_deflection_mm.toFixed(2)} mm`]],
      [["Mass of beam"], [`${values.mass_g.toFixed(1)} g`]],
    ]),
    element("p", `${material.name}, ${material.basis}. Source: ${material.source}.`, "muted"),
    element("p", "Analytic beam theory, run in your browser. Not finite element analysis.", "muted"),
  );
  view?.show(report);
  syncControls(report.beam);
}

function syncControls(beam) {
  for (const slider of document.querySelectorAll("[data-param]")) {
    slider.value = beam[slider.dataset.param];
    slider.nextElementSibling.textContent = `${beam[slider.dataset.param]} mm`;
  }
  $("#material").value = beam.material;
}

// Replace one argument value in the user's code, leaving everything else as written.
function setArgument(name, value) {
  const pattern = new RegExp(`^([^#\\n]*\\b${name}\\s*=\\s*)("[^"\\n]*"|'[^'\\n]*'|[\\d.]+)`, "m");
  if (!pattern.test(code.value)) {
    status.textContent = `Couldn't find ${name}=… in your code. Edit it by hand or press Reset.`;
    return false;
  }
  code.value = code.value.replace(pattern, (_, start) => start + value);
  save();
  return true;
}

for (const slider of document.querySelectorAll("[data-param]")) {
  slider.addEventListener("input", () => {
    slider.nextElementSibling.textContent = `${slider.value} mm`;
  });
  slider.addEventListener("change", () => {
    if (setArgument(slider.dataset.param, slider.value)) run();
  });
}
$("#material").addEventListener("change", (event) => {
  if (setArgument("material", `"${event.target.value}"`)) run();
});

let escaped = false;
code.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    run();
  } else if (event.key === "Tab" && !event.shiftKey && !escaped) {
    event.preventDefault();
    code.setRangeText("    ", code.selectionStart, code.selectionEnd, "end");
    save();
  }
  escaped = event.key === "Escape";
});
code.addEventListener("input", save);

runButton.addEventListener("click", () => {
  run();
  // On phones only one panel shows, so move to the results.
  if (matchMedia("(max-width: 860px)").matches) selectTab("results");
});
stopButton.addEventListener("click", () => stop("Stopped."));
$("#reset").addEventListener("click", () => {
  code.value = STARTER;
  save();
  run();
});

function selectTab(name) {
  workspace.dataset.tab = name;
  for (const button of document.querySelectorAll(".tabs button")) {
    button.setAttribute("aria-pressed", String(button.dataset.tab === name));
  }
}
for (const button of document.querySelectorAll(".tabs button")) {
  button.addEventListener("click", () => selectTab(button.dataset.tab));
}

$("#vibrate").addEventListener("change", (event) => view?.setVibrate(event.target.checked));

code.value = restore() ?? STARTER;
startWorker();

// The 3D view loads separately: the challenge still works without it.
import("/assets/view.js")
  .then(({ createView }) => {
    view = createView($("#view"));
    view.setVibrate($("#vibrate").checked);
    if (results.querySelector(".verdict")) run();
  })
  .catch((error) => {
    console.error(error);
    $("#view").replaceChildren(element("p", "The 3D view isn't available on this device.", "muted"));
  });
