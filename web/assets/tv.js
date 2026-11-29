// Detects televisions automatically. There is no standard "this is a TV" signal, so this checks
// the browser's name and whether there is no pointer on a wide screen. A computer plugged into a
// TV looks like a computer; the large-screen sizing in styles.css, or Settings, covers that case.
import { settings } from "/assets/prefs.js";

const TV_NAMES = /smart-?tv|hbbtv|netcast|web0s|apple ?tv|google ?tv|android ?tv|bravia|viera|crkey|roku|playstation|xbox|\btv\b/i;
const FIRE_TV = /\bAFT[A-Z]{1,4}\b/;
const OVERRIDE_KEY = "tv-override"; // set by ?tv=1 or ?tv=0, kept for this browser tab only

const noPointer = matchMedia("(pointer: none) and (min-width: 960px)");

function override() {
  const asked = new URLSearchParams(location.search).get("tv");
  try {
    if (asked !== null) sessionStorage.setItem(OVERRIDE_KEY, asked === "0" ? "0" : "1");
    return sessionStorage.getItem(OVERRIDE_KEY);
  } catch {
    return asked === null ? null : asked === "0" ? "0" : "1";
  }
}

// The address wins, then the saved setting, then detection.
function apply() {
  const forced = override();
  const chosen = settings().tv;
  const agent = navigator.userAgent;
  const detected = TV_NAMES.test(agent) || FIRE_TV.test(agent) || noPointer.matches;
  const fallback = chosen === "auto" ? detected : chosen === "on";
  document.documentElement.toggleAttribute("data-tv", forced === null ? fallback : forced === "1");
}

apply();
noPointer.addEventListener("change", apply);
addEventListener("settings-changed", apply);
