// One reusable way to split a long list into pages.
import { element } from "/assets/catalog.js";
import { icon } from "/assets/icons.js";

// The items on one page. A page number outside the range is brought back inside it.
export function pageOf(items, perPage, wanted = 1) {
  const pages = Math.max(1, Math.ceil(items.length / perPage));
  const page = Math.min(pages, Math.max(1, Math.trunc(Number(wanted)) || 1));
  return { page, pages, items: items.slice((page - 1) * perPage, page * perPage) };
}

// Previous, page numbers and Next. Empty when everything fits on one page.
export function pager({ page, pages }, label, go) {
  const nav = element("nav", "", "pager");
  nav.setAttribute("aria-label", `Pages of ${label}`);
  if (pages <= 1) {
    nav.hidden = true;
    return nav;
  }
  const button = (content, target, name) => {
    const node = element("button", content);
    node.type = "button";
    node.dataset.page = target;
    if (name) {
      node.setAttribute("aria-label", name);
      node.title = name;
    }
    node.disabled = target < 1 || target > pages;
    node.addEventListener("click", (event) => {
      event.stopPropagation(); // the list may be redrawn, so outside-click handlers must not see this
      go(target);
    });
    return node;
  };
  const back = button("", page - 1, "Previous page");
  back.innerHTML = icon("back"); // fixed markup
  const next = button("", page + 1, "Next page");
  next.innerHTML = icon("forward");
  // The first, the last, and the pages around this one.
  const shown = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  nav.append(back);
  shown.forEach((number, i) => {
    if (i && number - shown[i - 1] > 1) nav.append(element("span", "…"));
    const choice = button(String(number), number, `Page ${number} of ${pages}`);
    if (number === page) choice.setAttribute("aria-current", "page");
    nav.append(choice);
  });
  nav.append(next);
  return nav;
}

// Keep a list paged inside `box`. `render` turns one page of items into a node.
export function pagedList(box, { perPage, label, render }) {
  let all = [];
  let wanted = 1;
  const draw = () => {
    const view = pageOf(all, perPage, wanted);
    wanted = view.page;
    box.replaceChildren(
      render(view.items),
      pager(view, label, (page) => {
        wanted = page;
        draw();
        box.querySelector('[aria-current="page"]')?.focus();
      }),
    );
  };
  return {
    // Show new items; `reset` goes back to the first page, as after a search.
    show(items, { reset = false } = {}) {
      all = items;
      if (reset) wanted = 1;
      draw();
    },
  };
}
