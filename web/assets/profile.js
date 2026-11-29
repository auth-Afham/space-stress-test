// Device-only profile: progress, saved code, share cards and data controls.
import { codeKey, element, loadChallenges, read, solvedKey } from "/assets/catalog.js";
import { initSwitcher } from "/assets/tabs.js";

const FIRST_RELEASE_KEY = "challenge-1-code";
const OWN_KEY = /^(code:|solved:|challenge-1-code$|layout-mode$|language$|tv-mode$)/;
const CAPTIONS = {
  beam: {
    bonus: "My bracket survived, and lost weight doing it.",
    passed: "My bracket survived. Engineers may now exhale.",
    none: "My bracket is still a work in progress. So am I.",
  },
  rover: {
    bonus: "My rover stayed upright without even spreading out.",
    passed: "My rover did not fall over. A proud day.",
    none: "My rover chose to lie down.",
  },
};
const STATE = { bonus: "SOLVED WITH BONUS", passed: "SOLVED", none: "NOT SOLVED YET" };

const $ = (selector) => document.querySelector(selector);
let challenges = [];

const savedCode = (id) => read(codeKey(id)) ?? (id === "bracket-stiffness" ? read(FIRST_RELEASE_KEY) : null);
const outcome = (id) => (["passed", "bonus"].includes(read(solvedKey(id))) ? read(solvedKey(id)) : "none");
const address = (id) => `/challenge.html?id=${encodeURIComponent(id)}`;

function ownData() {
  try {
    return Object.fromEntries(
      Object.keys(localStorage).filter((key) => OWN_KEY.test(key)).map((key) => [key, localStorage.getItem(key)]),
    );
  } catch {
    return {};
  }
}

function remove(...keys) {
  try {
    for (const key of keys) localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

function item(challenge, detail, ...extra) {
  const row = element("li", "", "card");
  const heading = element("h2");
  const link = element("a", challenge.title);
  link.href = address(challenge.id);
  heading.append(link);
  row.append(heading, element("p", detail, "muted"), ...extra);
  return row;
}

function showProgress() {
  const solved = challenges.filter((challenge) => outcome(challenge.id) !== "none").length;
  $("#summary").textContent = `${solved} of ${challenges.length} challenges solved.`;
  $("#progress-list").replaceChildren(
    ...challenges.map((challenge) => {
      const state = outcome(challenge.id);
      const text =
        state === "bonus" ? "★ Solved with bonus"
        : state === "passed" ? "✔ Solved"
        : savedCode(challenge.id) !== null ? "In progress"
        : "Not started";
      return item(challenge, text);
    }),
  );
}

function showSaved() {
  const rows = challenges
    .filter((challenge) => savedCode(challenge.id) !== null)
    .map((challenge) => {
      const button = element("button", "Delete this code");
      button.type = "button";
      button.addEventListener("click", () => {
        if (!confirm(`Delete your saved code for "${challenge.title}"?`)) return;
        const keys = [codeKey(challenge.id)];
        if (challenge.id === "bracket-stiffness") keys.push(FIRST_RELEASE_KEY);
        remove(...keys);
        refresh();
      });
      return item(challenge, `${savedCode(challenge.id).split("\n").length} lines saved`, button);
    });
  $("#saved-list").replaceChildren(
    ...(rows.length ? rows : [element("li", "No saved code yet. Edit a challenge and it appears here.")]),
  );
}

function wrap(context, text, width) {
  const lines = [""];
  for (const word of text.split(" ")) {
    const attempt = `${lines.at(-1)} ${word}`.trim();
    if (context.measureText(attempt).width <= width || !lines.at(-1)) lines[lines.length - 1] = attempt;
    else lines.push(word);
  }
  return lines;
}

function drawCard() {
  const challenge = challenges.find((entry) => entry.id === $("#share-challenge").value);
  if (!challenge) return;
  const state = outcome(challenge.id);
  const canvas = $("#card");
  const context = canvas.getContext("2d");
  const { width, height } = canvas;

  context.fillStyle = "#0e1424";
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#cfd9ff";
  for (let i = 0; i < 90; i += 1) {
    // Fixed pseudo-random star positions, so the card looks the same every time.
    context.fillRect((i * 137.5) % width, (i * 89.3 + i * i * 3.1) % height, (i % 3) + 1, (i % 3) + 1);
  }
  context.strokeStyle = "#3a4a86";
  context.lineWidth = 3;
  for (const radius of [150, 240, 330]) {
    context.beginPath();
    context.arc(width - 80, 90, radius, 0, Math.PI * 2);
    context.stroke();
  }

  context.textBaseline = "alphabetic";
  context.fillStyle = "#93b0ff";
  context.font = "600 34px system-ui, Arial, sans-serif";
  context.fillText("SPACE STRESS TEST", 70, 90);
  context.fillStyle = "#ffffff";
  context.font = "700 70px system-ui, Arial, sans-serif";
  wrap(context, CAPTIONS[challenge.kind][state], width - 140).forEach((line, index) => {
    context.fillText(line, 70, 230 + index * 86);
  });
  context.fillStyle = state === "none" ? "#ff8a80" : "#6fd18f";
  context.font = "700 38px system-ui, Arial, sans-serif";
  context.fillText(STATE[state], 70, 470);
  context.fillStyle = "#a3abb7";
  context.font = "30px system-ui, Arial, sans-serif";
  context.fillText(`Challenge: ${challenge.title}`, 70, 525);
  context.fillText("Self-reported · demonstration project", 70, 575);
  canvas.setAttribute("aria-label", `${CAPTIONS[challenge.kind][state]} ${STATE[state]}: ${challenge.title}`);
}

function download(blob, name) {
  const link = element("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function refresh() {
  showProgress();
  showSaved();
  drawCard();
}

$("#share-challenge").addEventListener("change", drawCard);
$("#download").addEventListener("click", () => {
  $("#card").toBlob((blob) => blob && download(blob, `space-stress-test-${$("#share-challenge").value}.png`));
});
$("#export").addEventListener("click", () => {
  download(new Blob([JSON.stringify(ownData(), null, 2)], { type: "application/json" }), "space-stress-test-data.json");
});
$("#erase").addEventListener("click", () => {
  if (!confirm("Delete all your saved code and progress from this browser?")) return;
  $("#data-status").textContent = remove(...Object.keys(ownData()))
    ? "Your data was deleted."
    : "This browser is blocking storage.";
  refresh();
});

initSwitcher($("#views"));
loadChallenges()
  .then((loaded) => {
    challenges = loaded;
    $("#share-challenge").replaceChildren(...challenges.map((c) => new Option(c.title, c.id)));
    refresh();
  })
  .catch((error) => {
    console.error(error);
    $("#summary").textContent = "The challenges couldn't load. Reload the page to try again.";
  });
