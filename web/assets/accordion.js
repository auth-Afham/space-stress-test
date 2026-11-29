// One reusable collapsible section, built on <details> so it works with keyboards and screen readers.
export function accordion(title, content, { open = false, note = "" } = {}) {
  const details = document.createElement("details");
  details.className = "accordion card";
  details.open = open;
  const summary = document.createElement("summary");
  const heading = document.createElement("span");
  heading.textContent = title;
  summary.append(heading);
  if (note) {
    const extra = document.createElement("small");
    extra.textContent = note;
    summary.append(extra);
  }
  const body = document.createElement("div");
  body.className = "accordion-body";
  body.append(...[content].flat());
  details.append(summary, body);
  return details;
}
