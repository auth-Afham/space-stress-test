// Shared header and footer. Both render the same navigation, so their links always match.
import "/assets/tv.js";
import "/assets/eggs.js";
import { otherLanguageName, switchLanguage, t, translatePage } from "/assets/i18n.js";
import { drawIcons, icon } from "/assets/icons.js";

const NAV = [
  { label: "Home", icon: "home", href: "/" },
  { label: "Challenges", icon: "target", href: "/challenges.html" },
  {
    label: "Product",
    icon: "box",
    items: [
      { label: "Products", icon: "box", href: "/products.html" },
      { label: "Pricing", icon: "tag", href: "/pricing.html" },
      { label: "Roadmap", icon: "map", href: "/roadmap.html" },
    ],
  },
  {
    label: "Help",
    icon: "help",
    items: [
      { label: "Resources", icon: "book", href: "/resources.html" },
      { label: "FAQ", icon: "help", href: "/faq.html" },
      { label: "Support", icon: "chat", href: "/support.html" },
      { label: "Status", icon: "pulse", href: "/status.html" },
    ],
  },
  {
    label: "About",
    icon: "info",
    items: [
      { label: "About", icon: "info", href: "/about.html" },
      { label: "Privacy", icon: "shield", href: "/privacy.html" },
      { label: "Terms", icon: "file", href: "/terms.html" },
    ],
  },
  { label: "Profile", icon: "user", href: "/profile.html" },
];

const path = location.pathname === "/index.html" ? "/" : location.pathname;
// The single challenge page belongs to the Challenges section.
const here = path === "/challenge.html" ? "/challenges.html" : path;

const label = (item) => t(`nav.${item.label.toLowerCase()}`, item.label);

function link(item) {
  const current = item.href === here ? ' aria-current="page"' : "";
  return `<a href="${item.href}"${current}>${icon(item.icon)}<span>${label(item)}</span></a>`;
}

function entry(item) {
  if (!item.items) return `<li>${link(item)}</li>`;
  const current = item.items.some((child) => child.href === here) ? ' class="current"' : "";
  return `<li><details class="menu"><summary${current}>${icon(item.icon)}<span>${label(item)}</span>${icon("down")}</summary>
    <ul>${item.items.map((child) => `<li>${link(child)}</li>`).join("")}</ul></details></li>`;
}

const brand = () => `<a class="brand" href="/">${icon("rocket")}<span>Space Stress Test</span></a>`;
const demo = () => `<span class="demo">${icon("info")}<span>${t("demo", "Demo only. Not for real design.")}</span></span>`;
const language = () =>
  `<button type="button" class="language" data-language>${icon("globe")}<span>${otherLanguageName}</span></button>`;

// Header: one row with dropdowns.
class SiteHeader extends HTMLElement {
  connectedCallback() {
    this.innerHTML = `<header class="topbar">
      ${brand()}
      <nav aria-label="Main"><ul>${NAV.map(entry).join("")}</ul></nav>
      <div class="extras">${demo()}${language()}</div>
    </header>`;
    // The challenge page needs the header's height to fill the rest of the screen.
    new ResizeObserver(([box]) => {
      document.documentElement.style.setProperty("--header-height", `${box.target.offsetHeight}px`);
    }).observe(this.firstElementChild);
  }
}

// Footer: the same links laid out as a site map, with no dropdowns.
class SiteFooter extends HTMLElement {
  connectedCallback() {
    const row = (items) => `<ul>${items.map((item) => `<li>${link(item)}</li>`).join("")}</ul>`;
    const groups = NAV.filter((item) => item.items)
      .map((group) => `<div class="group"><h2>${label(group)}</h2>${row(group.items)}</div>`)
      .join("");
    this.innerHTML = `<footer class="sitemap">
      <div>${brand()}<p>${demo()}</p>${language()}</div>
      <nav aria-label="Footer"><div class="group">${row(NAV.filter((item) => !item.items))}</div>${groups}</nav>
    </footer>`;
  }
}

customElements.define("site-header", SiteHeader);
customElements.define("site-footer", SiteFooter);
translatePage();
drawIcons();
document.addEventListener("click", (event) => {
  if (event.target.closest("[data-language]")) switchLanguage();
});

/* Dropdowns: one open at a time; close on outside click or Escape; stay on screen. */
const openMenus = () => document.querySelectorAll("details.menu[open]");

document.addEventListener(
  "toggle",
  (event) => {
    const menu = event.target;
    if (!menu.matches?.("details.menu") || !menu.open) return;
    for (const other of openMenus()) if (other !== menu) other.open = false;
    const list = menu.querySelector("ul");
    list.classList.remove("end");
    list.classList.toggle("end", list.getBoundingClientRect().right > document.documentElement.clientWidth);
  },
  true,
);
document.addEventListener("click", (event) => {
  for (const menu of openMenus()) if (!menu.contains(event.target)) menu.open = false;
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  for (const menu of openMenus()) {
    menu.open = false;
    menu.querySelector("summary").focus();
  }
});
