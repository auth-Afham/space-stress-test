// Challenge list and the visitor's saved progress.
export async function loadChallenges() {
  const response = await fetch("/py/challenges/challenges.json");
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function write(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be blocked; the page still works without saving.
  }
}

export const LEVELS = ["Beginner", "Starter", "Intermediate", "Advanced"];
export const TOPIC_ICONS = { Structures: "cube", Rovers: "rover", Satellites: "satellite", Telescopes: "telescope", "Deep space": "satellite", Drones: "drone" };

// "Solved with bonus", "Solved", "In progress" or "Not started".
export function statusOf(id) {
  const solved = read(`solved:${id}`);
  if (solved === "bonus") return "Solved with bonus";
  if (solved === "passed") return "Solved";
  const started = read(`code:${id}`) ?? (id === "bracket-stiffness" ? read("challenge-1-code") : null);
  return started === null ? "Not started" : "In progress";
}

export const codeKey = (id) => `code:${id}`;
export const solvedKey = (id) => `solved:${id}`; // "passed" or "bonus"

export function element(tag, text = "", className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}
