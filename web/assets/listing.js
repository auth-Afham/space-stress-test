// The challenge list: search, filters, sorting and grouping, all kept in the address.
import { accordion } from "/assets/accordion.js";
import { LEVELS, TOPIC_ICONS, element, loadChallenges, statusOf } from "/assets/catalog.js";
import { icon } from "/assets/icons.js";

const form = document.querySelector("#filters");
const list = document.querySelector("#list");
const NAMES = ["q", "level", "topic", "status", "sort", "group"];
const DEFAULTS = { sort: "easy", group: "level" };
let all = [];

function card(challenge) {
  const item = element("li", "", "card");
  const link = element("a", "", "card-link");
  link.href = `/challenge.html?id=${encodeURIComponent(challenge.id)}`;
  const picture = element("img", "", "thumb");
  Object.assign(picture, { src: `/assets/img/${challenge.id}.svg`, alt: "", width: 400, height: 240 });
  const body = element("div");
  const heading = element("h2");
  heading.innerHTML = icon(TOPIC_ICONS[challenge.topic] ?? "cube"); // fixed markup, no data
  heading.append(challenge.title);
  const details = element("p", `${challenge.topic} · ${challenge.level} `, "muted");
  const status = statusOf(challenge.id);
  if (status.startsWith("Solved")) {
    details.append(element("span", `${status === "Solved" ? "✔" : "★"} ${status}`, "badge pass"));
  } else if (status === "In progress") details.append(element("span", status, "badge"));
  body.append(heading, element("p", challenge.summary), details);
  link.append(picture, body);
  item.append(link);
  return item;
}

function cards(challenges) {
  const items = element("ul", "", "stack");
  items.append(...challenges.map(card));
  return items;
}

function chosen() {
  return Object.fromEntries(NAMES.map((name) => [name, form.elements[name].value]));
}

function draw() {
  const { q, level, topic, status, sort, group } = chosen();
  const words = q.trim().toLowerCase();
  const rank = (challenge) => LEVELS.indexOf(challenge.level);
  const found = all
    .filter((c) => !level || c.level === level)
    .filter((c) => !topic || c.topic === topic)
    .filter((c) => !status || statusOf(c.id) === status)
    .filter((c) => !words || `${c.title} ${c.summary} ${c.simple} ${c.topic} ${c.level}`.toLowerCase().includes(words))
    .sort((a, b) => {
      if (sort === "title") return a.title.localeCompare(b.title);
      return (sort === "hard" ? rank(b) - rank(a) : rank(a) - rank(b)) || a.title.localeCompare(b.title);
    });
  document.querySelector("#count").textContent = `Showing ${found.length} of ${all.length} challenges.`;

  if (!found.length) {
    list.replaceChildren(element("p", "No challenge matches these filters. Change one, or press Clear filters.", "card"));
  } else if (group === "none") {
    list.replaceChildren(cards(found));
  } else {
    const order = group === "level"
      ? (sort === "hard" ? [...LEVELS].reverse() : LEVELS)
      : [...new Set(found.map((c) => c.topic))].sort();
    list.replaceChildren(
      ...order
        .map((name) => [name, found.filter((c) => c[group] === name)])
        .filter(([, members]) => members.length)
        .map(([name, members]) => {
          const done = members.filter((c) => statusOf(c.id).startsWith("Solved")).length;
          return accordion(name, cards(members), { open: true, note: `${done} of ${members.length} solved` });
        }),
    );
  }

  const params = new URLSearchParams(
    Object.entries(chosen()).filter(([name, value]) => value && value !== DEFAULTS[name]),
  );
  history.replaceState(null, "", `${location.pathname}${params.size ? `?${params}` : ""}`);
}

form.addEventListener("input", draw);
form.addEventListener("submit", (event) => event.preventDefault());
form.addEventListener("reset", () => setTimeout(draw)); // after the fields have cleared

async function start() {
  all = await loadChallenges();
  const options = (name, values) => form.elements[name].append(...values.map((value) => new Option(value, value)));
  options("level", LEVELS);
  options("topic", [...new Set(all.map((c) => c.topic))].sort());
  const asked = new URLSearchParams(location.search);
  for (const name of NAMES) {
    const field = form.elements[name];
    const value = asked.get(name);
    if (value === null) continue;
    // Ignore values that aren't among a menu's choices.
    if (field.options && ![...field.options].some((option) => option.value === value)) continue;
    field.value = value;
  }
  const solved = all.filter((c) => statusOf(c.id).startsWith("Solved")).length;
  document.querySelector("#progress").textContent =
    `${solved} of ${all.length} solved. Progress is saved in this browser only.`;
  draw();
}

start().catch((error) => {
  console.error(error);
  list.replaceChildren(element("p", "The challenges couldn't load. Reload the page to try again."));
});
