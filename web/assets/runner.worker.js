// Runs Python off the main thread so a long or endless script can be stopped.
// Keep PYODIDE_VERSION in step with tools/stage_browser_files.py. The deployed site hosts Pyodide itself
// (fast and cached); when that copy is missing, as when running locally, fall back to the public CDN.
const PYODIDE_VERSION = "0.27.7";
const PYODIDE_LOCAL = `/pyodide/${PYODIDE_VERSION}/`;
const PYODIDE_CDN = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
const FILES = [
  "solvers/__init__.py",
  "solvers/beam.py",
  "solvers/rover.py",
  "solvers/space.py",
  "solvers/drones.py",
  "solvers/challenge.py",
  "materials/materials.yaml",
  "challenges/challenges.json",
];

// Each start-up step reports how long it took, so a slow browser shows where the time went.
const started = performance.now();
const timings = {};
function step(name, label) {
  timings[name] = Math.round(performance.now() - started) / 1000;
  postMessage({ type: "progress", step: name, label, seconds: timings[name] });
}

// A short loop that a normal browser finishes in a few milliseconds. A browser that has switched off
// the JavaScript speed-up (for example Edge with Enhanced security on Strict) takes hundreds, and also
// starts Python 10 to 20 times slower, so the page warns the visitor.
function measureSpeed() {
  const begin = performance.now();
  let total = 0;
  for (let i = 0; i < 1e7; i++) total += i;
  const ms = performance.now() - begin;
  return total < 0 ? 0 : ms; // the test on total keeps the loop from being optimised away
}

async function load() {
  postMessage({ type: "speed", ms: Math.round(measureSpeed()) });
  let base = PYODIDE_LOCAL;
  try {
    importScripts(`${base}pyodide.js`);
  } catch {
    base = PYODIDE_CDN;
    importScripts(`${base}pyodide.js`);
  }
  step("script", "Starting Python…");
  const pyodide = await loadPyodide({ indexURL: base });
  step("runtime", "Loading libraries…");
  await pyodide.loadPackage("pyyaml");
  step("libraries", "Loading solvers…");
  for (const folder of ["solvers", "materials", "challenges"]) {
    pyodide.FS.mkdirTree(`/app/${folder}`);
  }
  for (const file of FILES) {
    const response = await fetch(`/py/${file}`);
    if (!response.ok) throw new Error(`could not load ${file}`);
    pyodide.FS.writeFile(`/app/${file}`, await response.text());
  }
  pyodide.runPython("import sys; sys.path.insert(0, '/app')");
  const challenge = pyodide.pyimport("solvers.challenge");
  step("solvers", "Ready");
  return challenge;
}

const ready = load();
ready.then(
  () => postMessage({ type: "ready", timings }),
  (error) => postMessage({ type: "failed", error: String(error) }),
);

onmessage = async ({ data }) => {
  try {
    const challenge = await ready;
    postMessage({ type: "result", id: data.id, ...JSON.parse(challenge.run(data.code, data.id)) });
  } catch (error) {
    postMessage({ type: "result", id: data.id, ok: false, error: String(error), output: "" });
  }
};
