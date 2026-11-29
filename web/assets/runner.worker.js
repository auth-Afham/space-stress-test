// Runs Python off the main thread so a long or endless script can be stopped.
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.27.7/full/";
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

async function load() {
  importScripts(`${PYODIDE}pyodide.js`);
  const pyodide = await loadPyodide({ indexURL: PYODIDE });
  await pyodide.loadPackage("pyyaml");
  for (const folder of ["solvers", "materials", "challenges"]) {
    pyodide.FS.mkdirTree(`/app/${folder}`);
  }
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
    postMessage({ type: "result", id: data.id, ...JSON.parse(challenge.run(data.code, data.id)) });
  } catch (error) {
    postMessage({ type: "result", id: data.id, ok: false, error: String(error), output: "" });
  }
};
