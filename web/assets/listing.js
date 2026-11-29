import { element, loadChallenges, read, solvedKey } from "/assets/catalog.js";
import { enableArrowKeys, selectTab } from "/assets/tabs.js";

const topics = document.querySelector("#topics");
const list = document.querySelector("#list");
const SOLVED = { passed: "✔ Solved", bonus: "★ Solved with bonus" };

function card(challenge) {
  const item = element("li", "", "card");
  const heading = element("h2");
  const link = element("a", challenge.title);
  link.href = `/challenge.html?id=${encodeURIComponent(challenge.id)}`;
  heading.append(link);
  const done = SOLVED[read(solvedKey(challenge.id))];
  const details = element("p", `${challenge.topic} · ${challenge.level} `, "muted");
  if (done) details.append(element("span", done, "badge pass"));
  item.append(heading, element("p", challenge.summary), details);
  return item;
}

async function start() {
  const all = await loadChallenges();
  const names = ["All", ...new Set(all.map((challenge) => challenge.topic))];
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
    list.replaceChildren(...all.filter((c) => topic === "All" || c.topic === topic).map(card));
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
