// Viewing preferences, stored in this browser. They work with or without an account.
const KEY = "settings";
export const DEFAULTS = {
  theme: "system", // system | light | dark
  text: "normal", // normal | large
  font: "mission", // mission | readable | system
  motion: "system", // system | on | off
  particles: true,
  mascot: true,
  confetti: true,
  tv: "auto", // auto | on | off
  sound: "off", // off | one of the tracks in audio.js
  volume: 0.3,
};
const ALLOWED = {
  theme: ["system", "light", "dark"],
  text: ["normal", "large"],
  font: ["mission", "readable", "system"],
  motion: ["system", "on", "off"],
  tv: ["auto", "on", "off"],
  sound: ["off", "space", "piano", "lofi", "uplift"],
};

export function settings() {
  let stored = {};
  try {
    stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {};
  } catch {
    // Unreadable or blocked storage: use the defaults.
  }
  const result = { ...DEFAULTS };
  for (const [name, fallback] of Object.entries(DEFAULTS)) {
    const value = stored[name];
    if (typeof value !== typeof fallback) continue;
    if (ALLOWED[name] && !ALLOWED[name].includes(value)) continue;
    result[name] = name === "volume" ? Math.min(1, Math.max(0, value)) : value;
  }
  return result;
}

const reduced = matchMedia("(prefers-reduced-motion: reduce)");

export function motionAllowed() {
  const { motion } = settings();
  return motion === "on" || (motion === "system" && !reduced.matches);
}

export function applySettings() {
  const { theme, text, font } = settings();
  const root = document.documentElement;
  if (theme === "system") delete root.dataset.theme;
  else root.dataset.theme = theme;
  if (font === "mission") delete root.dataset.font;
  else root.dataset.font = font;
  root.toggleAttribute("data-large-text", text === "large");
  root.toggleAttribute("data-still", !motionAllowed());
}

// Returns false if the choice couldn't be saved; it still applies to this page.
export function setSetting(name, value) {
  const next = { ...settings(), [name]: value };
  let saved = true;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    saved = false;
  }
  applySettings();
  dispatchEvent(new CustomEvent("settings-changed", { detail: { name, value } }));
  return saved;
}

export function resetSettings() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing stored to remove.
  }
  applySettings();
  dispatchEvent(new CustomEvent("settings-changed", { detail: { name: "reset" } }));
}

reduced.addEventListener("change", applySettings);
// A change made in another tab applies here too.
addEventListener("storage", (event) => {
  if (event.key !== KEY && event.key !== null) return;
  applySettings();
  dispatchEvent(new CustomEvent("settings-changed", { detail: { name: "other-tab" } }));
});
applySettings();
