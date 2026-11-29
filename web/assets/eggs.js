// Easter eggs. EGG_GUIDE is the developer's list: the admin page shows it and
// docs/EASTER_EGGS.md repeats it (a test keeps the two in step).
import { confetti } from "/assets/particles.js";

export const EGG_GUIDE = [
  { name: "Rover's last message", how: "Tap the “Demo only” label 5 times quickly", where: "Any page (header or footer)", difficulty: "Easy" },
  { name: "Rover's last message", how: "Type mars", where: "Any page, outside text boxes", difficulty: "Needs a keyboard" },
  { name: "Gravity fact", how: "Type moon", where: "Any page, outside text boxes", difficulty: "Needs a keyboard" },
  { name: "Confetti launch", how: "Press ↑ ↑ ↓ ↓ ← → ← → B A", where: "Any page, outside text boxes", difficulty: "For those who know" },
  { name: "Bonus celebration", how: "Pass a challenge with its bonus", where: "Challenge page", difficulty: "Earned" },
];

const EGGS = {
  mars: {
    quote: "“My battery is low and it's getting dark.”",
    note: "A reporter's paraphrase of the last data from NASA's Opportunity rover in 2018. The rover sent readings, not these words.",
    link: "https://science.nasa.gov/mission/mer-opportunity/",
    linkText: "Read about Opportunity",
    picture: "/assets/img/mars-rover.jpg",
    credit: "Photo of a later rover, Perseverance: NASA/JPL-Caltech/MSSS",
  },
  moon: {
    quote: "Lower gravity won't save a top-heavy rover.",
    note: "In a static sideways tip-over, gravity cancels out: the tipping angle is the same on Earth, the Moon and Mars.",
    link: "/challenge.html?id=rover-slope",
    linkText: "Try the rover challenge",
  },
  launch: {
    quote: "Liftoff! You found the old secret code.",
    note: "Now use that persistence on the Mars drone challenge.",
    link: "/challenge.html?id=mars-lift",
    linkText: "Fly on Mars",
    party: true,
  },
};
const KONAMI = "arrowup,arrowup,arrowdown,arrowdown,arrowleft,arrowright,arrowleft,arrowright,b,a";
const TAPS = 5;
const TAP_WINDOW_MS = 2500;

let typed = "";
let keys = [];
let taps = [];

function node(tag, text) {
  const created = document.createElement(tag);
  created.textContent = text;
  return created;
}

function reveal({ quote, note, link, linkText, picture, credit, party }) {
  if (document.querySelector("dialog.egg")) return;
  const dialog = document.createElement("dialog");
  dialog.className = "egg card";
  const anchor = node("a", linkText);
  anchor.href = link;
  const close = node("button", "Close");
  close.type = "button";
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => dialog.remove());
  dialog.append(node("h2", quote), node("p", note), anchor, close);
  if (picture) {
    const figure = document.createElement("figure");
    const image = document.createElement("img");
    Object.assign(image, { src: picture, alt: "A rover on Mars" });
    figure.append(image, node("figcaption", credit));
    dialog.prepend(figure);
  }
  document.body.append(dialog);
  dialog.showModal();
  if (party) confetti();
}

document.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.target.closest?.("input, textarea, select, dialog")) return;
  keys = [...keys, event.key.toLowerCase()].slice(-10);
  if (keys.join() === KONAMI) {
    keys = [];
    reveal(EGGS.launch);
    return;
  }
  if (event.key.length !== 1) return;
  typed = (typed + event.key.toLowerCase()).slice(-4);
  const word = ["mars", "moon"].find((candidate) => typed.endsWith(candidate));
  if (word) {
    typed = "";
    reveal(EGGS[word]);
  }
});

document.addEventListener("click", (event) => {
  if (!event.target.closest?.(".demo")) return;
  const now = Date.now();
  taps = [...taps.filter((time) => now - time < TAP_WINDOW_MS), now];
  if (taps.length >= TAPS) {
    taps = [];
    reveal(EGGS.mars);
  }
});
