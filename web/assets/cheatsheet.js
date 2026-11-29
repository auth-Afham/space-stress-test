// Builds the formula sheet from the same text the challenges show.
import { element, loadChallenges } from "/assets/catalog.js";
import { DOCS } from "/assets/docs.js";

const sheet = document.getElementById("formulas");

loadChallenges()
  .then((challenges) => {
    const seen = new Map(); // formulas -> challenge titles
    for (const challenge of challenges) {
      const { formulas } = challenge.docs ?? DOCS[challenge.kind];
      seen.set(formulas, [...(seen.get(formulas) ?? []), challenge.title]);
    }
    sheet.replaceChildren(
      ...[...seen].map(([formulas, titles]) => {
        const card = element("div", "", "card");
        card.append(element("h2", titles.join(", ")), element("pre", formulas));
        return card;
      }),
    );
  })
  .catch((error) => {
    console.error(error);
    sheet.replaceChildren(element("p", "The formulas couldn't load. Reload the page to try again."));
  });
