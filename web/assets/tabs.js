// Switcher: one visible panel at a time. Buttons carry data-pane="<panel id>".
export function selectTab(tablist, id) {
  for (const button of tablist.querySelectorAll("[role=tab]")) {
    const selected = button.dataset.pane === id;
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
  }
}

// Left and right arrow keys move between tabs, so keyboards and TV remotes work.
export function enableArrowKeys(tablist, onSelect) {
  tablist.addEventListener("click", (event) => {
    const button = event.target.closest("[role=tab]");
    if (button) onSelect(button.dataset.pane);
  });
  tablist.addEventListener("keydown", (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    const buttons = [...tablist.querySelectorAll("[role=tab]")];
    const index = buttons.indexOf(event.target);
    if (index < 0) return;
    event.preventDefault();
    const next = buttons[(index + step + buttons.length) % buttons.length];
    onSelect(next.dataset.pane);
    next.focus();
  });
}

// A single switcher where every tab belongs to the same list.
export function initSwitcher(tablist) {
  const show = (id) => {
    selectTab(tablist, id);
    for (const button of tablist.querySelectorAll("[role=tab]")) {
      document.getElementById(button.dataset.pane).hidden = button.dataset.pane !== id;
    }
  };
  enableArrowKeys(tablist, show);
  show(tablist.querySelector("[role=tab]").dataset.pane);
}

for (const tablist of document.querySelectorAll("[data-switcher]")) initSwitcher(tablist);
