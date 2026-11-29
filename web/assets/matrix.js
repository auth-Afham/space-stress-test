// A grid of ideas by field, with the visitor's own learning status.
import { element, loadChallenges, read, solvedKey, write } from "/assets/catalog.js";
import { enableArrowKeys, selectTab } from "/assets/tabs.js";

const KEY = "matrix";
const NAMES = { none: "Not started", learning: "Learning", practised: "Practised", confident: "Confident", planned: "No challenge yet" };
const $ = (selector) => document.querySelector(selector);
let domains = [];
let challenges = [];
let open = null;

function marks() {
  try {
    const stored = JSON.parse(read(KEY) ?? "{}");
    return stored && typeof stored === "object" ? stored : {};
  } catch {
    return {};
  }
}

function stateOf(item) {
  const own = marks()[item.id];
  if (own === "confident") return "confident";
  if (item.challenges.some((id) => read(solvedKey(id)))) return "practised";
  if (own === "learning") return "learning";
  return item.challenges.length ? "none" : "planned";
}

function cell(item) {
  const state = stateOf(item);
  const button = element("button", "", "technique-cell");
  button.type = "button";
  button.dataset.id = item.id;
  button.dataset.state = state;
  button.append(element("small", item.id), element("span", item.name), element("em", NAMES[state]));
  button.addEventListener("click", () => show(item));
  return button;
}

function draw() {
  $("#matrix").replaceChildren(
    ...domains.map((group, index) => {
      const column = element("section", "", "domain");
      column.id = `domain-${index}`;
      column.append(element("h2", group.domain), ...group.items.map(cell));
      return column;
    }),
  );
  const all = domains.flatMap((group) => group.items);
  const count = (state) => all.filter((item) => stateOf(item) === state).length;
  $("#summary").textContent =
    `${all.length} ideas: ${count("confident")} confident, ${count("practised")} practised, ${count("learning")} learning.`;
  choose(document.querySelector("#domains [aria-selected=true]")?.dataset.pane ?? "domain-0");
}

// On narrower screens one field shows at a time; on wide screens all of them do.
function choose(id) {
  selectTab($("#domains"), id);
  for (const column of document.querySelectorAll(".domain")) column.classList.toggle("chosen", column.id === id);
}

function show(item) {
  open = item;
  $("#detail-title").textContent = `${item.id} · ${item.name}`;
  $("#detail-simple").textContent = item.simple;
  $("#detail-formula").textContent = item.formula;
  $("#detail-check").textContent = item.check;
  const links = $("#detail-links");
  links.replaceChildren(item.challenges.length ? "Practise: " : "There is no challenge for this yet.");
  item.challenges.forEach((id, index) => {
    const link = element("a", challenges.find((c) => c.id === id)?.title ?? id);
    link.href = `/challenge.html?id=${encodeURIComponent(id)}`;
    links.append(index ? ", " : "", link);
  });
  $("#detail-state").value = marks()[item.id] ?? "";
  $("#detail").showModal();
}

$("#detail-state").addEventListener("change", (event) => {
  const all = marks();
  if (event.target.value) all[open.id] = event.target.value;
  else delete all[open.id];
  write(KEY, JSON.stringify(all));
  draw();
});
$("#detail-close").addEventListener("click", () => $("#detail").close());
$("#detail").addEventListener("close", () => document.querySelector(`[data-id="${open.id}"]`)?.focus());

async function start() {
  const [matrix, list] = await Promise.all([
    fetch("/data/matrix.json").then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    }),
    loadChallenges(),
  ]);
  domains = matrix;
  challenges = list;
  $("#domains").replaceChildren(
    ...domains.map((group, index) => {
      const button = element("button", group.domain);
      button.type = "button";
      button.setAttribute("role", "tab");
      button.dataset.pane = `domain-${index}`;
      return button;
    }),
  );
  enableArrowKeys($("#domains"), choose);
  draw();
}

start().catch((error) => {
  console.error(error);
  $("#summary").textContent = "The matrix couldn't load. Reload the page to try again.";
});
