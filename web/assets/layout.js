// Shared header and footer. Both render the same navigation, so their links always match.
import "/assets/tv.js";
import "/assets/eggs.js";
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

function link({ label, icon: name, href }) {
  const current = href === here ? ' aria-current="page"' : "";
  return `<a href="${href}"${current}>${icon(name)}<span>${label}</span></a>`;
}

function entry(item) {
  if (!item.items) return `<li>${link(item)}</li>`;
  const current = item.items.some((child) => child.href === here) ? ' class="current"' : "";
  return `<li><details class="menu"><summary${current}>${icon(item.icon)}<span>${item.label}</span>${icon("down")}</summary>
    <ul>${item.items.map((child) => `<li>${link(child)}</li>`).join("")}</ul></details></li>`;
}

function siteBar(tag, label) {
  return `<${tag} class="bar">
    <a class="brand" href="/">${icon("rocket")}<span>Space Stress Test</span></a>
    <nav aria-label="${label}"><ul>${NAV.map(entry).join("")}</ul></nav>
    <span class="demo muted">Demo only. Not for real design.</span>
  </${tag}>`;
}

class SiteHeader extends HTMLElement {
  connectedCallback() {
    this.innerHTML = siteBar("header", "Main");
  }
}

class SiteFooter extends HTMLElement {
  connectedCallback() {
    this.innerHTML = siteBar("footer", "Footer");
  }
}

customElements.define("site-header", SiteHeader);
customElements.define("site-footer", SiteFooter);
drawIcons();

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
