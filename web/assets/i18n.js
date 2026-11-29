// English is written in the pages. Other languages cover the menus, home page and sign-in.
import { JAPANESE } from "/assets/lang/ja.js";
import { MALAY } from "/assets/lang/ms.js";

const KEY = "language";
export const LANGUAGES = [
  { code: "en", short: "EN", name: "English" },
  { code: "ms", short: "BM", name: "Bahasa Melayu" },
  { code: "ja", short: "JA", name: "日本語" },
];
const DICTIONARIES = { en: {}, ms: MALAY, ja: JAPANESE };
const FULLY_TRANSLATED = { "/": ["ms", "ja"], "/index.html": ["ms", "ja"], "/login.html": ["ms", "ja"], "/privacy.html": ["ms"] };

function stored() {
  try {
    const code = localStorage.getItem(KEY);
    return Object.hasOwn(DICTIONARIES, code ?? "") ? code : "en";
  } catch {
    return "en";
  }
}

export const language = stored();
export const t = (key, english) => DICTIONARIES[language][key] ?? english;

export function translatePage() {
  document.documentElement.lang = language;
  for (const node of document.querySelectorAll("[data-i18n]")) {
    node.textContent = t(node.dataset.i18n, node.textContent);
  }
  // Mark English-only content so browsers use the right fonts and readers pronounce it correctly.
  if (language !== "en" && !FULLY_TRANSLATED[location.pathname]?.includes(language)) {
    document.querySelector("main")?.setAttribute("lang", "en");
  }
}

export function setLanguage(code) {
  try {
    localStorage.setItem(KEY, code);
  } catch {
    return false; // without storage the choice cannot be kept
  }
  location.reload();
  return true;
}
