import { TRACKS, syncSound } from "/assets/audio.js";
import { read, write } from "/assets/catalog.js";
import { paintRange } from "/assets/range.js";
import { resetSettings, setSetting, settings } from "/assets/prefs.js";

const form = document.getElementById("settings");
const error = document.getElementById("error");
const note = document.getElementById("sound-note");

document.getElementById("sound").append(...TRACKS.map((track) => new Option(track.name, track.id)));

function fill() {
  const current = settings();
  for (const field of form.elements) {
    if (!field.name || field.name === "layout") continue;
    if (field.type === "checkbox") field.checked = current[field.name];
    else field.value = current[field.name];
    if (field.type === "range") paintRange(field);
  }
  form.elements.layout.value = read("layout-mode") === "single" ? "single" : "split";
  note.textContent = current.sound === "off"
    ? "Sound is off. It is made in your browser as you listen."
    : "The music carries on from page to page. If your browser holds it back, one click or key press continues it.";
}

function saved(ok) {
  error.hidden = ok;
  error.textContent = ok ? "" : "This browser is blocking storage, so the setting lasts only for this page.";
  document.getElementById("saved").textContent = ok ? "Saved." : "";
}

form.addEventListener("input", (event) => {
  const field = event.target;
  if (field.name === "layout") {
    write("layout-mode", field.value);
    saved(read("layout-mode") === field.value);
    return;
  }
  const value = field.type === "checkbox" ? field.checked : field.type === "range" ? Number(field.value) : field.value;
  saved(setSetting(field.name, value));
  if ((field.name === "sound" || field.name === "volume") && !syncSound()) {
    note.textContent = "This browser can't generate sound.";
  }
});
form.addEventListener("submit", (event) => event.preventDefault());
document.getElementById("reset").addEventListener("click", () => {
  resetSettings();
  write("layout-mode", "split");
  syncSound();
  fill();
  saved(true);
});
addEventListener("settings-changed", fill);
fill();
