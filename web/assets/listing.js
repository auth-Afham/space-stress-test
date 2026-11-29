import { element, loadChallenges, read, solvedKey } from "/assets/catalog.js";
import { icon } from "/assets/icons.js";
import { enableArrowKeys, selectTab } from "/assets/tabs.js";

const topics = document.querySelector("#topics");
const list = document.querySelector("#list");
const SOLVED = { passed: "✔ Solved", bonus: "★ Solved with bonus" };


function card(challenge) {
  const item = element("li", "", "card");
  const link = element("a", "", "card-link");
  link.href = `/challenge.html?id=${encodeURIComponent(challenge.id)}`;
  const picture = element("img", "", "thumb");
  Object.assign(picture, { src: `/assets/img/${challenge.id}.svg`, alt: "", width: 400, height: 240 });
  link.append(picture);
  const body = element("div");
  const details = element("p", `${challenge.topic} · ${challenge.level} `, "muted");
  const done = SOLVED[read(solvedKey(challenge.id))];
  if (done) details.append(element("span", done, "badge pass"));
  const heading = element("h2");
  const symbols = { rover: "rover", orbit: "satellite", power: "satellite", telescope: "telescope", link: "satellite" };
  heading.innerHTML = icon(symbols[challenge.kind] ?? "cube"); // fixed markup, no data
  heading.append(challenge.title);
  body.append(heading, element("p", challenge.summary), details);
  link.append(body);
  item.append(link);
  return item;
}

async function start() {
  const all = await loadChallenges();
  const names = ["All", "Beginner", ...new Set(all.map((challenge) => challenge.topic))];
  topics.replaceChildren(
    ...names.map((name) => {
      const button = element("button", name);
      button.type = "button";
      button.setAttribute("role", "tab");
      button.dataset.pane = name;
      return button;
    }),
  );
  const filter = (topic) => {
    selectTab(topics, topic);
    const wanted = (c) => topic === "All" || c.topic === topic || c.level === topic;
    list.replaceChildren(...all.filter(wanted).map(card));
  };
  enableArrowKeys(topics, filter);
  filter("All");
  const solved = all.filter((challenge) => SOLVED[read(solvedKey(challenge.id))]).length;
  document.querySelector("#progress").textContent =
    `${solved} of ${all.length} solved. Progress is saved in this browser only.`;
}

start().catch((error) => {
  console.error(error);
  list.replaceChildren(element("li", "The challenges couldn't load. Reload the page to try again."));
});
