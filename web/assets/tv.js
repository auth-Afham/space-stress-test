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

/* Remote control: in TV mode the arrow keys move to the nearest control in that direction. Smart TV
 * browsers often do this themselves; a computer plugged into a TV does not. A control that already
 * used the key (tabs, charts, sliders, text boxes) keeps it. With nothing that way, the page scrolls. */
const DIRECTIONS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select, textarea, summary, [tabindex]:not([tabindex="-1"])';

function keepsKey(target, key) {
  const sideways = key === "ArrowLeft" || key === "ArrowRight";
  if (target.matches?.("textarea")) {
    if (key === "ArrowUp") return target.selectionStart !== 0;
    if (key === "ArrowDown") return target.selectionEnd !== target.value.length;
    return true;
  }
  if (target.matches?.("select")) return !sideways;
  if (target.matches?.('input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"])')) return sideways;
  return false;
}

function nearest(from, [dx, dy], root) {
  let best = null;
  let bestScore = Infinity;
  for (const element of root.querySelectorAll(FOCUSABLE)) {
    if (element === document.activeElement || element.matches(".skip")) continue;
    const box = element.getBoundingClientRect();
    if (!box.width || !box.height || !element.checkVisibility({ visibilityProperty: true })) continue;
    // Distance travelled in the pressed direction, edge to edge; the box must lie that way.
    const ahead = dx > 0 ? box.left - from.right : dx < 0 ? from.left - box.right : dy > 0 ? box.top - from.bottom : from.top - box.bottom;
    if (ahead < -4) continue;
    const aside = dx
      ? Math.max(0, box.top - from.bottom, from.top - box.bottom)
      : Math.max(0, box.left - from.right, from.left - box.right);
    const centres = dx ? Math.abs(box.top + box.height / 2 - from.top - from.height / 2) : Math.abs(box.left + box.width / 2 - from.left - from.width / 2);
    const score = Math.max(0, ahead) + aside * 3 + centres * 0.1;
    if (score < bestScore) [best, bestScore] = [element, score];
  }
  return best;
}

addEventListener("keydown", (event) => {
  const direction = DIRECTIONS[event.key];
  if (!direction || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (!document.documentElement.hasAttribute("data-tv") || keepsKey(event.target, event.key)) return;
  const root = document.querySelector("dialog[open]") ?? document.body;
  const active = document.activeElement;
  // With nothing focused, start from just above the top left of the screen.
  const from = active && active !== document.body ? active.getBoundingClientRect() : new DOMRect(0, -1, 1, 1);
  const next = nearest(from, active === document.body ? [0, 1] : direction, root);
  if (!next) return;
  const box = next.getBoundingClientRect();
  if (box.top > innerHeight * 1.5 || box.bottom < -innerHeight / 2) return; // too far off: scroll towards it first
  event.preventDefault();
  next.focus({ preventScroll: true });
  next.scrollIntoView({ block: "nearest", inline: "nearest" });
});
