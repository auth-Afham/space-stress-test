// Runs Python off the main thread so a long or endless script can be stopped.
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.27.7/full/";
const FILES = [
  "solvers/__init__.py",
  "solvers/beam.py",
  "solvers/challenge.py",
  "materials/materials.yaml",
];

async function load() {
  importScripts(`${PYODIDE}pyodide.js`);
  const pyodide = await loadPyodide({ indexURL: PYODIDE });
  await pyodide.loadPackage("pyyaml");
  pyodide.FS.mkdirTree("/app/solvers");
  pyodide.FS.mkdirTree("/app/materials");
  for (const file of FILES) {
    const response = await fetch(`/py/${file}`);
    if (!response.ok) throw new Error(`could not load ${file}`);
    pyodide.FS.writeFile(`/app/${file}`, await response.text());
  }
  pyodide.runPython("import sys; sys.path.insert(0, '/app')");
  return pyodide.pyimport("solvers.challenge");
}

const ready = load();
ready.then(
  () => postMessage({ type: "ready" }),
  (error) => postMessage({ type: "failed", error: String(error) }),
);

onmessage = async ({ data }) => {
  try {
    const challenge = await ready;
    postMessage({ type: "result", ...JSON.parse(challenge.run(data.code)) });
  } catch (error) {
    postMessage({ type: "result", ok: false, error: String(error), output: "" });
  }
};
