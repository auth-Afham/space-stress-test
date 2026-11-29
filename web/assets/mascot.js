// Pip, a small probe that flies behind the page. Drawn for this site. Decoration only.
import { motionAllowed, settings } from "/assets/prefs.js";

const PIP = `<svg viewBox="0 0 140 110" aria-hidden="true" focusable="false">
  <path class="flame" d="M36 54 18 62l18 8Z" fill="#ff8c26"/>
  <g stroke="#27348f" stroke-width="2">
    <path d="M70 34V18M70 90v8" fill="none"/>
    <rect x="48" y="2" width="44" height="16" rx="2" fill="#3f7fd8"/>
    <rect x="52" y="96" width="36" height="12" rx="2" fill="#3f7fd8"/>
    <path d="M59 2v16M70 2v16M81 2v16M64 96v12M76 96v12" fill="none"/>
  </g>
  <rect x="34" y="32" width="76" height="60" rx="30" fill="#eef0fb" stroke="#27348f" stroke-width="3"/>
  <rect x="58" y="44" width="46" height="30" rx="15" fill="#10142f"/>
  <circle cx="84" cy="59" r="8" fill="#6fcdd4"/>
  <circle cx="87" cy="56" r="2.6" fill="#ffffff"/>
  <path d="M104 40l16-14" stroke="#27348f" stroke-width="3" fill="none"/>
  <circle cx="123" cy="23" r="5.500" fill="#ff8c26"/>
  <path d="M62 82q10 6 22 0" stroke="#27348f" stroke-width="3" fill="none" stroke-linecap="round"/>
</svg>`; // fixed markup

let pip = null;

function sync() {
  const wanted = settings().mascot && motionAllowed();
  if (wanted && !pip) {
    pip = document.createElement("div");
    pip.className = "mascot";
    pip.innerHTML = PIP;
    document.body.append(pip);
  } else if (!wanted && pip) {
    pip.remove();
    pip = null;
  }
}

addEventListener("settings-changed", sync);
sync();
