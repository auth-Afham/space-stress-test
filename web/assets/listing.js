// The challenge list: search, filters, sorting, grouping and pages, all kept in the address.
import { accordion } from "/assets/accordion.js";
import { LEVELS, TOPIC_ICONS, element, loadChallenges, statusOf } from "/assets/catalog.js";
import { icon } from "/assets/icons.js";
import { pageOf, pager } from "/assets/pager.js";

const form = document.querySelector("#filters");
const list = document.querySelector("#list");
const NAMES = ["q", "level", "topic", "status", "sort", "group"];
const DEFAULTS = { sort: "easy", group: "level" };
const PER_PAGE = 6;
let all = [];
let page = 1;

function card(challenge) {
  const item = element("li", "", "card");
  item.dataset.topic = challenge.topic;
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
  // Put group members next to each other first, so pages follow the groups.
  const order = group === "level"
    ? (sort === "hard" ? [...LEVELS].reverse() : LEVELS)
    : [...new Set(found.map((c) => c.topic))].sort();
  const sorted = group === "none" ? found : order.flatMap((name) => found.filter((c) => c[group] === name));
  const view = pageOf(sorted, PER_PAGE, page);
  page = view.page;
  const first = (page - 1) * PER_PAGE;
  document.querySelector("#count").textContent = found.length
    ? `Showing ${first + 1}–${first + view.items.length} of ${found.length} challenges (${all.length} in total).`
    : `No challenges shown (${all.length} in total).`;

  let content;
  if (!found.length) {
    content = [element("p", "No challenge matches these filters. Change one, or press Clear filters.", "card")];
  } else if (group === "none") {
    content = [cards(view.items)];
  } else {
    content = order
      .map((name) => [name, view.items.filter((c) => c[group] === name)])
      .filter(([, members]) => members.length)
      .map(([name, members]) => {
        const whole = found.filter((c) => c[group] === name);
        const done = whole.filter((c) => statusOf(c.id).startsWith("Solved")).length;
        return accordion(name, cards(members), { open: true, note: `${done} of ${whole.length} solved` });
      });
  }
  list.replaceChildren(...content, pager(view, "challenges", turn));

  const params = new URLSearchParams(
    Object.entries(chosen()).filter(([name, value]) => value && value !== DEFAULTS[name]),
  );
  if (page > 1) params.set("page", page);
  history.replaceState(null, "", `${location.pathname}${params.size ? `?${params}` : ""}`);
}

function turn(wanted) {
  page = wanted;
  draw();
  document.querySelector("#count").scrollIntoView({ block: "start" });
  list.querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
}

// A changed search or filter starts again at the first page.
function refilter() {
  page = 1;
  draw();
}

form.addEventListener("input", refilter);
form.addEventListener("submit", (event) => event.preventDefault());
form.addEventListener("reset", () => setTimeout(refilter)); // after the fields have cleared

async function start() {
  all = await loadChallenges();
  const options = (name, values) => form.elements[name].append(...values.map((value) => new Option(value, value)));
  options("level", LEVELS);
  options("topic", [...new Set(all.map((c) => c.topic))].sort());
  const asked = new URLSearchParams(location.search);
  page = Number(asked.get("page")) || 1;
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
