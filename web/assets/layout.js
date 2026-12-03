// Shared header and footer. Both list the same pages from one list. Signing in lives in the
// header only; the footer carries ownership, notices and credits.
import { setSetting, settings } from "/assets/prefs.js";
import "/assets/tv.js";
import "/assets/eggs.js";
import { TRACKS, syncSound } from "/assets/audio.js";
import "/assets/mascot.js";
import "/assets/range.js";
import { GITHUB } from "/assets/welcome.js";
import { ACCENTS, avatarNode, current } from "/assets/account.js";
import { LANGUAGES, language, setLanguage, t, translatePage } from "/assets/i18n.js";
import { drawIcons, icon } from "/assets/icons.js";

const page = (label, name, href) => ({ label, icon: name, href });
const NAV = [
  page("Home", "home", "/"),
  page("Challenges", "target", "/challenges.html"),
  {
    label: "Learn",
    icon: "book",
    items: [page("Matrix", "grid", "/matrix.html"), page("Resources", "book", "/resources.html"), page("Space weather", "pulse", "/spaceweather.html"), page("Storm forecast", "satellite", "/stormforecast.html")],
  },
  {
    label: "Product",
    icon: "box",
    items: [
      page("Products", "box", "/products.html"),
      page("Pricing", "tag", "/pricing.html"),
      page("Quote simulation", "file", "/quote.html"),
      page("Roadmap", "map", "/roadmap.html"),
    ],
  },
  {
    label: "Help",
    icon: "help",
    items: [
      page("FAQ", "help", "/faq.html"),
      page("Support", "chat", "/support.html"),
      page("Status", "pulse", "/status.html"),
    ],
  },
  {
    label: "About",
    icon: "info",
    items: [
      page("About", "info", "/about.html"),
      page("Progress", "chart", "/progress.html"),
      page("News", "news", "/news.html"),
      page("Privacy", "shield", "/privacy.html"),
      page("Terms", "file", "/terms.html"),
    ],
  },
];
// The last entry depends on whether someone is signed in.
const SIGN_IN = page("Sign in", "user", "/login.html");
const PROFILE = page("Profile", "user", "/profile.html");
const SETTINGS = page("Settings", "gear", "/settings.html");
const THEMES = [["system", "monitor", "Match device"], ["light", "sun", "Light"], ["dark", "moon", "Dark"]];

const path = location.pathname === "/index.html" ? "/" : location.pathname;
// Pages that belong under another menu entry.
const here = { "/challenge.html": "/challenges.html", "/checkout.html": "/pricing.html" }[path] ?? path;

const label = (item) => t(`nav.${item.label.toLowerCase().replace(" ", "")}`, item.label);
const currentMark = (href) => (href === here ? ' aria-current="page"' : "");
const link = (item, withIcon = true) =>
  `<a href="${item.href}"${currentMark(item.href)}>${withIcon ? icon(item.icon) : ""}<span>${label(item)}</span></a>`;
const brand = () => `<a class="brand" href="/"><img src="/assets/logo.svg" alt="" width="28" height="28"><span>Space Stress Test</span></a>`;
const demo = () => `<span class="demo">${t("demo", "Demo only")}</span>`;

function dropdown(className, summary, content) {
  return `<details class="menu ${className}"><summary>${summary}</summary><div class="drop">${content}</div></details>`;
}

function languageChoices() {
  const options = LANGUAGES.map(
    (entry) =>
      `<button type="button" lang="${entry.code}" data-language="${entry.code}" aria-pressed="${entry.code === language}">${entry.name}</button>`,
  ).join("");
  const note = language === "en" ? "" : `<p class="muted">${t("nav.partial", "")}</p>`;
  return options + note;
}

function languageMenu() {
  const chosen = LANGUAGES.find((entry) => entry.code === language);
  return dropdown(
    "languages",
    `${icon("globe")}<span class="short" title="${t("nav.language", "Language")}">${chosen.short}</span>${icon("down")}`,
    languageChoices(),
  );
}

// The signed-in name is text from the visitor, so it is added with textContent, never as markup.
function fillAccount(root) {
  const user = current();
  for (const slot of root.querySelectorAll("[data-account]")) {
    const item = user ? PROFILE : SIGN_IN;
    const anchor = document.createElement("a");
    anchor.className = "account";
    anchor.href = item.href;
    if (item.href === here) anchor.setAttribute("aria-current", "page");
    const text = document.createElement("span");
    text.textContent = user ? user.name : label(item);
    if (user) anchor.append(avatarNode(user, "small"), text);
    else {
      anchor.innerHTML = icon("user"); // fixed markup
      anchor.append(text);
    }
    anchor.title = user ? label(PROFILE) : label(SIGN_IN);
    slot.replaceChildren(anchor);
  }
}

// Theme and sound, one tap away; everything else is on the settings page.
function displayChoices() {
  const themes = THEMES.map(
    ([id, name, text]) =>
      `<button type="button" data-theme-choice="${id}">${icon(name)}<span>${t(`theme.${id}`, text)}</span></button>`,
  ).join("");
  const tracks = TRACKS.map((track) => `<option value="${track.id}">${track.name}</option>`).join("");
  return `<p>${t("display.theme", "Theme")}</p>${themes}
    <label class="sound">${icon("music")}<span>${t("display.sound", "Sound")}</span><select data-sound>${tracks}</select></label>
    ${link(SETTINGS)}`;
}

const displayMenu = () =>
  dropdown("display", `${icon("gear")}<span>${t("display.view", "View")}</span>${icon("down")}`, displayChoices());

// Show the saved theme and sound on every copy of the controls.
function showChoices() {
  const { theme, sound } = settings();
  for (const button of document.querySelectorAll("[data-theme-choice]")) {
    button.setAttribute("aria-pressed", String(button.dataset.themeChoice === theme));
  }
  for (const select of document.querySelectorAll("[data-sound]")) select.value = sound;
}

function header() {
  const entry = (item) => {
    if (!item.items) return `<li>${link(item, false)}</li>`;
    const mark = item.items.some((child) => child.href === here) ? "current" : "";
    return `<li>${dropdown(mark, `<span>${label(item)}</span>${icon("down")}`, item.items.map((c) => link(c)).join(""))}</li>`;
  };
  const everything = NAV.map((item) =>
    item.items ? `<p>${label(item)}</p>${item.items.map((c) => link(c)).join("")}` : link(item),
  ).join("");
  return `<header class="topbar">
    <a class="skip" href="#content">${t("nav.skip", "Skip to content")}</a>
    ${brand()}
    <nav class="primary" aria-label="Main"><ul>${NAV.map(entry).join("")}</ul></nav>
    <div class="extras">${demo()}${displayMenu()}${languageMenu()}<span data-account></span>
      ${dropdown("burger", `${icon("menu")}<span class="sr">${t("nav.menu", "Menu")}</span>`,
        `${everything}${displayChoices()}<p>${t("nav.language", "Language")}</p>${languageChoices()}<p>${demo()}</p>`)}
    </div>
  </header>`;
}

function footer() {
  const list = (items) => items.map((item) => `<li>${link(item, false)}</li>`).join("");
  const columns = NAV.filter((item) => item.items)
    .map((group) => `<div><h2>${label(group)}</h2><ul>${list(group.items)}</ul></div>`)
    .join("");
  const outside = (text, href) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
  return `<footer class="sitemap">
    <div class="columns">
      <div class="lead">${brand()}${demo()}
        <p lang="en">A space-engineering practice project, created and maintained by Afham.</p>
        <p class="links" lang="en">${outside("GitHub", GITHUB)}${outside("Portfolio", "https://ai-afham.netlify.app/")}</p>
        <button type="button" class="link-button" data-welcome lang="en">Read the welcome note</button>
      </div>
      <nav aria-label="Footer">
        <div><ul>${list(NAV.filter((item) => !item.items))}</ul></div>
        ${columns}
      </nav>
    </div>
    <div class="legal" lang="en">
      <p><strong>© ${new Date().getFullYear()} Afham. All rights reserved.</strong></p>
      <p>Demonstration only: nothing is sold, and no result is fit for real hardware.</p>
      <p>Not affiliated with or endorsed by NASA, Billplz, PayNet (FPX, DuitNow) or GitHub. Their names and marks belong to their owners. <a href="/terms.html#credits">Credits and licences</a></p>
    </div>
    <div class="baseline">${displayMenu()}${languageMenu()}</div>
  </footer>`;
}

// If the header's contents don't fit on one line (a long language, a narrow screen), use one menu button.
function fit(bar) {
  bar.classList.remove("compact");
  bar.classList.toggle("compact", bar.scrollWidth > bar.clientWidth + 1);
  document.documentElement.style.setProperty("--header-height", `${bar.offsetHeight}px`);
}

function applyAccent() {
  const accent = current()?.accent;
  if (ACCENTS.includes(accent)) document.documentElement.dataset.accent = accent;
  else delete document.documentElement.dataset.accent;
}

class SiteHeader extends HTMLElement {
  connectedCallback() {
    this.render();
    new ResizeObserver(() => fit(this.firstElementChild)).observe(document.documentElement);
    document.fonts?.ready.then(() => fit(this.firstElementChild));
    addEventListener("account-changed", () => this.render());
  }

  render() {
    this.innerHTML = header();
    fillAccount(this);
    showChoices();
    fit(this.firstElementChild);
  }
}

class SiteFooter extends HTMLElement {
  connectedCallback() {
    this.innerHTML = footer();
    showChoices();
  }
}

translatePage();
applyAccent();
customElements.define("site-header", SiteHeader);
customElements.define("site-footer", SiteFooter);
drawIcons();
addEventListener("account-changed", applyAccent);

/* "Skip to content" moves focus past the menu, whatever id the page's main part has. */
document.addEventListener("click", (event) => {
  const skip = event.target.closest("a.skip");
  const main = document.querySelector("main");
  if (!skip || !main) return;
  event.preventDefault();
  main.tabIndex = -1;
  main.focus({ preventScroll: true });
  main.scrollIntoView({ block: "start" });
});

/* Dropdowns: one open at a time; close on outside click or Escape; stay on screen. */
const openMenus = () => document.querySelectorAll("details.menu[open]");

document.addEventListener(
  "toggle",
  (event) => {
    const menu = event.target;
    if (!menu.matches?.("details.menu") || !menu.open) return;
    for (const other of openMenus()) if (other !== menu) other.open = false;
    const drop = menu.querySelector(".drop");
    drop.classList.remove("end");
    drop.classList.toggle("end", drop.getBoundingClientRect().right > document.documentElement.clientWidth);
  },
  true,
);
document.addEventListener("click", (event) => {
  const choice = event.target.closest("button[data-language]");
  if (choice) setLanguage(choice.dataset.language);
  const theme = event.target.closest("button[data-theme-choice]");
  if (theme) setSetting("theme", theme.dataset.themeChoice);
  for (const menu of openMenus()) if (!menu.contains(event.target)) menu.open = false;
});
document.addEventListener("change", (event) => {
  if (!event.target.matches("[data-sound]")) return;
  setSetting("sound", event.target.value);
  syncSound();
});
addEventListener("settings-changed", showChoices);
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  for (const menu of openMenus()) {
    menu.open = false;
    menu.querySelector("summary").focus();
  }
});
