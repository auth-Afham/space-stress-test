// Two feeds: project news kept with the site, and community updates the owner writes in admin.
import { accordion } from "/assets/accordion.js";
import { element } from "/assets/catalog.js";
import { pagedList } from "/assets/pager.js";
import { postCard } from "/assets/post.js";
import { initSwitcher } from "/assets/tabs.js";

const $ = (selector) => document.querySelector(selector);

async function load(url) {
  const response = await fetch(url, { cache: "no-cache" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function projectNews() {
  const entries = await load("/data/news.json"); // newest first
  const newest = entries.map((entry) => entry.date).sort().at(-1);
  $("#updated").textContent = `Last updated ${newest}.`;
  const releases = pagedList($("#news"), {
    perPage: 4,
    label: "project news",
    render(shown) {
      const group = element("div", "", "stack");
      group.append(...shown.map((entry) => {
        const list = element("ul");
        list.append(...entry.items.map((text) => element("li", text)));
        return accordion(entry.title, list, { open: entry === entries[0], note: entry.date });
      }));
      return group;
    },
  });
  releases.show(entries);
}

async function community() {
  const { posts } = await load("/api/posts");
  $("#community-note").textContent = posts.length
    ? "Written by the owner. Newest first."
    : "No community updates yet. Check back soon!";
  pagedList($("#posts"), {
    perPage: 3,
    label: "community updates",
    render(shown) {
      const list = element("ul", "", "posts");
      list.append(...shown.map((post) => postCard(post)));
      return list;
    },
  }).show(posts);
}

initSwitcher($("#feeds"));
if (location.hash === "#community") $('#feeds [data-pane="community"]').click();

projectNews().catch((error) => {
  console.error(error);
  $("#updated").textContent = "The news couldn't load. Reload the page to try again.";
});
community().catch((error) => {
  console.warn(error.message);
  $("#community-note").textContent =
    "Community updates need the project's server, which isn't answering. Reload the page to try again.";
});
