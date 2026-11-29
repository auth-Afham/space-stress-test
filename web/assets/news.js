import { accordion } from "/assets/accordion.js";
import { element } from "/assets/catalog.js";

async function start() {
  const response = await fetch("/data/news.json");
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const entries = await response.json(); // newest first
  const newest = entries.map((entry) => entry.date).sort().at(-1);
  document.getElementById("updated").textContent = `Last updated ${newest}.`;
  document.getElementById("news").replaceChildren(
    ...entries.map((entry, index) => {
      const list = element("ul");
      list.append(...entry.items.map((text) => element("li", text)));
      return accordion(entry.title, list, { open: index === 0, note: entry.date });
    }),
  );
}

start().catch((error) => {
  console.error(error);
  document.getElementById("updated").textContent = "The news couldn't load. Reload the page to try again.";
});
