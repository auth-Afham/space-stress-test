// Shared header and footer, and the TV mode (larger text) setting.
const MAIN_PAGES = [
  ["/", "Home"],
  ["/challenges.html", "Challenges"],
  ["/products.html", "Products"],
  ["/pricing.html", "Pricing"],
  ["/roadmap.html", "Roadmap"],
];
const FOOTER_PAGES = [
  ["/faq.html", "FAQ"],
  ["/support.html", "Support"],
  ["/status.html", "Status"],
  ["/about.html", "About"],
];
const TV_KEY = "tv-mode";

function stored() {
  try {
    return localStorage.getItem(TV_KEY) === "on";
  } catch {
    return false;
  }
}

function setTv(on) {
  document.documentElement.toggleAttribute("data-tv", on);
  try {
    localStorage.setItem(TV_KEY, on ? "on" : "off");
  } catch {
    // The setting then lasts for this page only.
  }
}

// Adding ?tv=1 to any address turns TV mode on, so it can be bookmarked on a television.
const asked = new URLSearchParams(location.search).get("tv");
if (asked !== null) setTv(asked !== "0");
else document.documentElement.toggleAttribute("data-tv", stored());

function links(pages) {
  const here = location.pathname === "/index.html" ? "/" : location.pathname;
  // The single challenge page belongs to the Challenges section.
  const section = here === "/challenge.html" ? "/challenges.html" : here;
  return pages
    .map(
      ([href, label]) =>
        `<a href="${href}"${href === section ? ' aria-current="page"' : ""}>${label}</a>`,
    )
    .join("");
}

class SiteHeader extends HTMLElement {
  connectedCallback() {
    this.innerHTML = `<header class="bar">
      <a class="brand" href="/">Space Stress Test</a>
      <nav aria-label="Main">${links(MAIN_PAGES)}</nav>
      <button type="button" class="tv-toggle">TV mode</button>
    </header>`;
    const toggle = this.querySelector(".tv-toggle");
    const sync = () =>
      toggle.setAttribute("aria-pressed", String(document.documentElement.hasAttribute("data-tv")));
    toggle.addEventListener("click", () => {
      setTv(!document.documentElement.hasAttribute("data-tv"));
      sync();
    });
    sync();
  }
}

class SiteFooter extends HTMLElement {
  connectedCallback() {
    this.innerHTML = `<footer>
      <nav aria-label="More">${links(FOOTER_PAGES)}</nav>
      <span>A demonstration project. Nothing is sold, and results are not fit for real design decisions.</span>
    </footer>`;
  }
}

customElements.define("site-header", SiteHeader);
customElements.define("site-footer", SiteFooter);
