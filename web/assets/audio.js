// Background sound generated in the browser with the Web Audio API: no audio files, no licences.
// Browsers only allow sound after the visitor interacts with the page.
import { settings } from "/assets/prefs.js";

export const TRACKS = [
  { id: "off", name: "Off" },
  { id: "space", name: "Space ambience" },
  { id: "piano", name: "Quiet piano" },
  { id: "lofi", name: "Lo-fi" },
  { id: "uplift", name: "Uplifting" },
];

const note = (semitonesFromA4) => 440 * 2 ** (semitonesFromA4 / 12);
const PENTATONIC = [-21, -19, -17, -14, -12, -9, -7, -5, -2, 0, 3];
const LOFI_CHORDS = [[-16, -12, -9, -5], [-14, -10, -7, -3], [-19, -16, -12, -9], [-21, -17, -14, -10]];
const UPLIFT_CHORDS = [[-21, -17, -14], [-14, -10, -7], [-12, -9, -5], [-16, -12, -9]];

let context = null;
let master = null;
let stopCurrent = null;
let playing = "off";

function voice(frequency, { at = context.currentTime, length = 1, type = "sine", level = 0.2, attack = 0.02, to = master }) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(level, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  oscillator.connect(gain).connect(to);
  oscillator.start(at);
  oscillator.stop(at + length + 0.05);
}

function noise(seconds) {
  const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
}

// Call `step` once per beat, slightly ahead of time so the timing stays even.
function sequence(beat, step) {
  let index = 0;
  let next = context.currentTime + 0.1;
  const timer = setInterval(() => {
    while (next < context.currentTime + 0.4) {
      step(index, next);
      index += 1;
      next += beat;
    }
  }, 100);
  return () => clearInterval(timer);
}

const PLAYERS = {
  space() {
    const bus = context.createGain();
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 600;
    const wind = noise(3);
    const windLevel = context.createGain();
    windLevel.gain.value = 0.04;
    wind.connect(filter).connect(windLevel).connect(bus);
    const drones = [-36, -29, -24.05, -23.95].map((pitch) => {
      const oscillator = context.createOscillator();
      const level = context.createGain();
      oscillator.frequency.value = note(pitch);
      level.gain.value = 0.09;
      oscillator.connect(level).connect(bus);
      oscillator.start();
      return oscillator;
    });
    bus.connect(master);
    wind.start();
    return () => {
      wind.stop();
      for (const drone of drones) drone.stop();
      bus.disconnect();
    };
  },
  piano() {
    return sequence(0.6, (index, at) => {
      if (index % 8 === 0) voice(note(PENTATONIC[(index / 8) % 3]), { at, length: 3.5, type: "triangle", level: 0.12 });
      if (Math.random() < 0.65) {
        const pitch = PENTATONIC[3 + Math.floor(Math.random() * (PENTATONIC.length - 3))];
        voice(note(pitch), { at, length: 2.2, type: "triangle", level: 0.14, attack: 0.008 });
      }
    });
  },
  lofi() {
    const warm = context.createBiquadFilter();
    warm.type = "lowpass";
    warm.frequency.value = 1400;
    warm.connect(master);
    const crackle = noise(2);
    const quiet = context.createGain();
    quiet.gain.value = 0.006;
    crackle.connect(quiet).connect(warm);
    crackle.start();
    const stop = sequence(0.75, (index, at) => {
      if (index % 4 === 0) {
        for (const pitch of LOFI_CHORDS[(index / 4) % LOFI_CHORDS.length]) {
          voice(note(pitch), { at, length: 2.8, type: "sawtooth", level: 0.035, attack: 0.15, to: warm });
        }
      }
      if (index % 2 === 0) voice(60, { at, length: 0.25, level: 0.35, attack: 0.005, to: warm });
      else voice(2200, { at, length: 0.05, type: "square", level: 0.012, attack: 0.003, to: warm });
    });
    return () => {
      stop();
      crackle.stop();
      warm.disconnect();
    };
  },
  uplift() {
    return sequence(0.25, (index, at) => {
      const chord = UPLIFT_CHORDS[Math.floor(index / 8) % UPLIFT_CHORDS.length];
      voice(note(chord[index % 3] + (index % 6 > 2 ? 24 : 12)), { at, length: 0.5, type: "triangle", level: 0.09 });
      if (index % 8 === 0) {
        for (const pitch of chord) voice(note(pitch), { at, length: 2, level: 0.07, attack: 0.3 });
        voice(note(chord[0] - 12), { at, length: 2, type: "triangle", level: 0.14, attack: 0.05 });
      }
    });
  },
};

export const soundState = () => ({ playing, waiting: settings().sound !== "off" && playing === "off" });

// Start, change or stop the sound to match the saved setting. Call after a click or key press.
export function syncSound() {
  const { sound, volume } = settings();
  const AudioContext = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!AudioContext) return false;
  if (sound === "off") {
    stopCurrent?.();
    stopCurrent = null;
    playing = "off";
    context?.suspend();
    return true;
  }
  if (!context) {
    context = new AudioContext();
    master = context.createGain();
    master.connect(context.destination);
  }
  master.gain.value = volume;
  context.resume();
  if (playing !== sound) {
    stopCurrent?.();
    stopCurrent = PLAYERS[sound]();
    playing = sound;
  }
  return true;
}

addEventListener("settings-changed", syncSound);
// A saved track starts at the first interaction with each new page.
const resume = () => {
  if (settings().sound !== "off") syncSound();
};
addEventListener("pointerdown", resume, { once: true });
addEventListener("keydown", resume, { once: true });
document.addEventListener("visibilitychange", () => {
  if (!context) return;
  if (document.hidden) context.suspend();
  else if (playing !== "off") context.resume();
});
