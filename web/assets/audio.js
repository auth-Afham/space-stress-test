// Background sound generated in the browser with the Web Audio API: no audio files, no licences.
//
// Each track is drawn once into a seamless loop and played on a shared clock. The clock is saved,
// so a new page or tab carries on from the same place instead of starting again, and a looping
// buffer needs no timers, so it keeps playing when the window is in the background.
// Only one open tab plays at a time. Browsers allow sound only after the visitor interacts.
import { settings } from "/assets/prefs.js";

export const TRACKS = [
  { id: "off", name: "Off" },
  { id: "space", name: "Space ambience" },
  { id: "piano", name: "Quiet piano" },
  { id: "lofi", name: "Lo-fi" },
  { id: "uplift", name: "Uplifting" },
];

const CLOCK = "music-clock"; // { track, started }: when the current track's first loop began
const LOCK = "stage-music"; // held by the one tab that is playing
const RATE = 22050;
const TAIL_s = 4; // room for the last notes to fade; folded back onto the start of the loop

const note = (semitonesFromA4) => 440 * 2 ** (semitonesFromA4 / 12);
const PENTATONIC = [-21, -19, -17, -14, -12, -9, -7, -5, -2, 0, 3];
const LOFI_CHORDS = [[-16, -12, -9, -5], [-14, -10, -7, -3], [-19, -16, -12, -9], [-21, -17, -14, -10]];
const UPLIFT_CHORDS = [[-21, -17, -14], [-14, -10, -7], [-12, -9, -5], [-16, -12, -9]];

// A repeatable random number generator, so every page draws exactly the same loop.
function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function voice(sound, to, frequency, { at, length = 1, type = "sine", level = 0.2, attack = 0.02 }) {
  const oscillator = sound.createOscillator();
  const gain = sound.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(level, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  oscillator.connect(gain).connect(to);
  oscillator.start(at);
  oscillator.stop(at + length + 0.05);
}

function noise(sound, to, level, seconds, random) {
  const buffer = sound.createBuffer(1, RATE * 3, RATE);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i += 1) samples[i] = random() * 2 - 1;
  const source = sound.createBufferSource();
  const gain = sound.createGain();
  source.buffer = buffer;
  source.loop = true;
  gain.gain.value = level;
  source.connect(gain).connect(to);
  source.start(0);
  source.stop(seconds);
}

function lowpass(sound, frequency) {
  const filter = sound.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = frequency;
  filter.connect(sound.destination);
  return filter;
}

// Call `step` for each beat of the loop.
function beats(seconds, beat, step) {
  for (let index = 0; index < Math.round(seconds / beat); index += 1) step(index, index * beat);
}

const SCORES = {
  space: {
    seconds: 24,
    draw(sound, seconds, random) {
      noise(sound, lowpass(sound, 600), 0.04, seconds, random);
      for (const pitch of [-36, -29, -24.05, -23.95]) {
        const oscillator = sound.createOscillator();
        const level = sound.createGain();
        // A whole number of cycles per loop, so the join can't be heard.
        oscillator.frequency.value = Math.round(note(pitch) * seconds) / seconds;
        level.gain.value = 0.09;
        oscillator.connect(level).connect(sound.destination);
        oscillator.start(0);
        oscillator.stop(seconds);
      }
    },
  },
  piano: {
    seconds: 38.4,
    draw(sound, seconds, random) {
      beats(seconds, 0.6, (index, at) => {
        if (index % 8 === 0) voice(sound, sound.destination, note(PENTATONIC[(index / 8) % 3]), { at, length: 3.5, type: "triangle", level: 0.12 });
        if (random() < 0.65) {
          const pitch = PENTATONIC[3 + Math.floor(random() * (PENTATONIC.length - 3))];
          voice(sound, sound.destination, note(pitch), { at, length: 2.2, type: "triangle", level: 0.14, attack: 0.008 });
        }
      });
    },
  },
  lofi: {
    seconds: 48,
    draw(sound, seconds, random) {
      const warm = lowpass(sound, 1400);
      noise(sound, warm, 0.006, seconds, random);
      beats(seconds, 0.75, (index, at) => {
        if (index % 4 === 0) {
          for (const pitch of LOFI_CHORDS[(index / 4) % LOFI_CHORDS.length]) {
            voice(sound, warm, note(pitch), { at, length: 2.8, type: "sawtooth", level: 0.035, attack: 0.15 });
          }
        }
        if (index % 2 === 0) voice(sound, warm, 60, { at, length: 0.25, level: 0.35, attack: 0.005 });
        else voice(sound, warm, 2200, { at, length: 0.05, type: "square", level: 0.012, attack: 0.003 });
      });
    },
  },
  uplift: {
    seconds: 32,
    draw(sound, seconds) {
      const out = sound.destination;
      beats(seconds, 0.25, (index, at) => {
        const chord = UPLIFT_CHORDS[Math.floor(index / 8) % UPLIFT_CHORDS.length];
        voice(sound, out, note(chord[index % 3] + (index % 6 > 2 ? 24 : 12)), { at, length: 0.5, type: "triangle", level: 0.09 });
        if (index % 8 === 0) {
          for (const pitch of chord) voice(sound, out, note(pitch), { at, length: 2, level: 0.07, attack: 0.3 });
          voice(sound, out, note(chord[0] - 12), { at, length: 2, type: "triangle", level: 0.14, attack: 0.05 });
        }
      });
    },
  },
};

const AudioContext = globalThis.AudioContext ?? globalThis.webkitAudioContext;
const loops = new Map(); // track id -> promise of its loop
let context = null;
let master = null;
let source = null;
let playing = "off"; // what this tab is playing
let release = null; // set while this tab holds the lock
let queue = null; // set while this tab holds or waits for the lock

async function drawLoop(id) {
  const { seconds, draw } = SCORES[id];
  const offline = new OfflineAudioContext(1, Math.ceil((seconds + TAIL_s) * RATE), RATE);
  draw(offline, seconds, seeded(id.length * 7919 + id.charCodeAt(0)));
  const full = (await offline.startRendering()).getChannelData(0);
  const loop = context.createBuffer(1, Math.round(seconds * RATE), RATE);
  const samples = loop.getChannelData(0);
  samples.set(full.subarray(0, samples.length));
  for (let i = samples.length; i < full.length; i += 1) samples[i - samples.length] += full[i];
  return loop;
}

// When the current track began. Choosing a different track starts a new clock.
function clock(track) {
  try {
    const saved = JSON.parse(localStorage.getItem(CLOCK) ?? "null");
    if (saved?.track === track && Number.isFinite(saved.started)) return saved.started;
  } catch {
    // Unreadable: start a new clock.
  }
  const started = Date.now();
  try {
    localStorage.setItem(CLOCK, JSON.stringify({ track, started }));
  } catch {
    // Without storage each page starts the track from the beginning.
  }
  return started;
}

const position = (track) => ((Date.now() - clock(track)) / 1000) % SCORES[track].seconds;

function silence() {
  try {
    source?.stop();
  } catch {
    // Already stopped.
  }
  source = null;
  playing = "off";
}

// Play the chosen track from where the shared clock says it should be.
async function start() {
  const track = settings().sound;
  if (!release || track === "off" || playing === track) return;
  clock(track);
  if (!loops.has(track)) loops.set(track, drawLoop(track));
  const loop = await loops.get(track);
  // The choice may have changed while the loop was being drawn.
  if (!release || settings().sound !== track || playing === track) return;
  silence();
  source = context.createBufferSource();
  source.buffer = loop;
  source.loop = true;
  const fade = context.createGain();
  fade.gain.setValueAtTime(0.0001, context.currentTime);
  fade.gain.exponentialRampToValueAtTime(1, context.currentTime + 0.4);
  source.connect(fade).connect(master);
  source.start(0, position(track));
  playing = track;
}

// Ask to be the tab that plays. If another tab has the job, wait until it closes or moves on.
function join() {
  if (queue) {
    start();
    return;
  }
  queue = new AbortController();
  if (!navigator.locks) {
    release = () => {};
    start();
    return;
  }
  navigator.locks
    .request(LOCK, { signal: queue.signal }, () =>
      new Promise((done) => {
        release = done;
        start();
      }))
    .catch((error) => {
      if (error.name !== "AbortError") console.warn("sound:", error.message);
    });
}

function leave() {
  silence();
  if (release) release();
  else queue?.abort();
  release = null;
  queue = null;
}

// A small button explains silence when the browser is waiting for a click.
function hint() {
  const wanted = settings().sound !== "off" && context && context.state !== "running";
  let button = document.querySelector(".music-hint");
  if (!wanted) {
    button?.remove();
    return;
  }
  if (button) return;
  button = document.createElement("button");
  button.type = "button";
  button.className = "music-hint";
  button.textContent = "♪ Tap to continue the music";
  button.addEventListener("click", () => syncSound());
  document.body.append(button);
}

export const soundState = () => ({
  playing,
  elsewhere: Boolean(queue) && !release, // another tab is playing
  waiting: settings().sound !== "off" && context?.state !== "running",
  position: playing === "off" ? null : position(playing),
});

// Start, change or stop the sound to match the saved setting.
export function syncSound() {
  if (!AudioContext) return false;
  const { sound, volume } = settings();
  if (sound === "off") {
    leave();
    try {
      localStorage.removeItem(CLOCK);
    } catch {
      // Nothing stored.
    }
    context?.suspend();
    hint();
    return true;
  }
  if (!context) {
    context = new AudioContext();
    master = context.createGain();
    master.connect(context.destination);
    context.addEventListener("statechange", () => {
      if (context.state === "running" && settings().sound !== "off") join();
      else if (context.state !== "running") leave();
      hint();
    });
  }
  master.gain.value = volume;
  if (context.state === "running") join();
  else context.resume().catch(() => {});
  setTimeout(hint, 700);
  return true;
}

addEventListener("settings-changed", syncSound);
// If the browser held the sound back, the first click or key press releases it.
const wake = () => {
  if (settings().sound !== "off" && context?.state !== "running") syncSound();
};
addEventListener("pointerdown", wake, true);
addEventListener("keydown", wake, true);
document.addEventListener("visibilitychange", () => !document.hidden && wake());
// Leaving a page hands the music to the next tab; coming back with the Back button resumes it.
addEventListener("pagehide", leave);
addEventListener("pageshow", (event) => event.persisted && syncSound());
// Carry on straight away where the browser allows it.
if (settings().sound !== "off") syncSound();
