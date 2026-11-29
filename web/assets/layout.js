// Shared header and footer: <site-header> and <site-footer>.
const PAGES = [
  ["/", "Home"],
  ["/challenge.html", "Challenge"],
  ["/roadmap.html", "Roadmap"],
  ["/faq.html", "FAQ"],
  ["/about.html", "About"],
];

class SiteHeader extends HTMLElement {
  connectedCallback() {
    const here = location.pathname === "/index.html" ? "/" : location.pathname;
    const links = PAGES.map(
      ([href, label]) =>
        `<a href="${href}"${href === here ? ' aria-current="page"' : ""}>${label}</a>`,
    ).join("");
    this.innerHTML = `<header class="bar"><a class="brand" href="/">Space Stress Test</a><nav aria-label="Main">${links}</nav></header>`;
  }
}

class SiteFooter extends HTMLElement {
  connectedCallback() {
    this.innerHTML =
      "<footer>A demonstration project. Nothing is sold, and results are not fit for real design decisions.</footer>";
  }
}

customElements.define("site-header", SiteHeader);
customElements.define("site-footer", SiteFooter);
