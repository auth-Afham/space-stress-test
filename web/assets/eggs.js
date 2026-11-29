// Easter eggs: type a word anywhere outside a text box.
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
};
const LONGEST = Math.max(...Object.keys(EGGS).map((word) => word.length));
let typed = "";

function node(tag, text) {
  const created = document.createElement(tag);
  created.textContent = text;
  return created;
}

function reveal({ quote, note, link, linkText, picture, credit }) {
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
}

document.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) return;
  if (event.target.closest?.("input, textarea, select, dialog")) return;
  typed = (typed + event.key.toLowerCase()).slice(-LONGEST);
  const word = Object.keys(EGGS).find((key) => typed.endsWith(key));
  if (word) {
    typed = "";
    reveal(EGGS[word]);
  }
});
