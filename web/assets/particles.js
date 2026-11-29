// The sky behind the page: stars of several colours, nine drifting planets and dwarf planet,
// passing comets, and a short burst of confetti for a bonus pass. Decoration only: sizes,
// colours and movement are not to scale.
import { motionAllowed, settings } from "/assets/prefs.js";

// Colour name in the stylesheet, and its share of the stars.
const STARS = [["white", 40], ["blue", 16], ["yellow", 20], ["orange", 14], ["red", 10]];
const PLANETS = [
  { colour: "mercury", size: 3 }, { colour: "venus", size: 4.5 }, { colour: "earth", size: 4.8 },
  { colour: "mars", size: 3.8 }, { colour: "jupiter", size: 10, bands: true }, { colour: "saturn", size: 8, ring: true },
  { colour: "uranus", size: 6.5 }, { colour: "neptune", size: 6.2 }, { colour: "pluto", size: 2.4 },
];
const STAR_COUNT = 130;
const COMET_GAP_s = [4, 11]; // shortest and longest wait between comets

let sky = null;
let frame = 0;

function canvas(className) {
  const node = document.createElement("canvas");
  node.className = className;
  node.setAttribute("aria-hidden", "true");
  const fit = () => {
    node.width = innerWidth;
    node.height = innerHeight;
  };
  fit();
  addEventListener("resize", fit);
  document.body.append(node);
  return node;
}

const between = (low, high) => low + Math.random() * (high - low);

function pickStarColour() {
  let roll = Math.random() * 100;
  return STARS.find(([, share]) => (roll -= share) < 0)?.[0] ?? "white";
}

function drawPlanet(context, planet, x, y, colour) {
  context.fillStyle = colour;
  context.beginPath();
  context.arc(x, y, planet.size, 0, Math.PI * 2);
  context.fill();
  if (planet.bands) {
    context.fillStyle = "rgb(110 60 30 / 0.55)";
    for (const offset of [-0.35, 0.25]) context.fillRect(x - planet.size * 0.85, y + offset * planet.size, planet.size * 1.7, planet.size * 0.18);
  }
  if (planet.ring) {
    context.strokeStyle = colour;
    context.lineWidth = 1.4;
    context.beginPath();
    context.ellipse(x, y, planet.size * 1.9, planet.size * 0.55, -0.4, 0, Math.PI * 2);
    context.stroke();
  }
}

function drawComet(context, comet) {
  const tailX = comet.x - comet.vx * 0.35;
  const tailY = comet.y - comet.vy * 0.35;
  const tail = context.createLinearGradient(comet.x, comet.y, tailX, tailY);
  tail.addColorStop(0, comet.colour);
  tail.addColorStop(1, "transparent");
  context.strokeStyle = tail;
  context.lineWidth = 2.2;
  context.beginPath();
  context.moveTo(comet.x, comet.y);
  context.lineTo(tailX, tailY);
  context.stroke();
}

function drift() {
  const node = canvas("particles");
  const context = node.getContext("2d");
  const stars = Array.from({ length: STAR_COUNT }, () => ({
    x: Math.random(), y: Math.random(), size: between(0.5, 2), colour: pickStarColour(),
    speed: between(0.002, 0.012), phase: between(0, Math.PI * 2),
  }));
  // Spread the planets in columns so they don't bunch up.
  const planets = PLANETS.map((planet, i) => ({
    ...planet, x: (i + between(0.2, 0.8)) / PLANETS.length, y: (i * 0.618 + 0.1) % 1, speed: between(0.003, 0.008),
  }));
  let comet = null;
  let nextComet = 1.5;
  let colours = {};
  let checked = -1;
  let before = null;

  const draw = (time) => {
    const seconds = time / 1000;
    const step = before === null ? 0 : Math.min(seconds - before, 0.1);
    before = seconds;
    if (checked < 0 || seconds - checked > 1) { // the theme may have changed
      const style = getComputedStyle(document.documentElement);
      const names = [...STARS.map(([name]) => `star-${name}`), ...PLANETS.map((planet) => planet.colour)];
      colours = Object.fromEntries(names.map((name) => [name, style.getPropertyValue(`--${name}`).trim()]));
      checked = seconds;
    }
    context.clearRect(0, 0, node.width, node.height);
    for (const star of stars) {
      star.y = (star.y - star.speed * step + 1) % 1;
      context.globalAlpha = 0.75 + 0.25 * Math.sin(seconds * 1.6 + star.phase); // twinkle
      context.fillStyle = colours[`star-${star.colour}`];
      context.beginPath();
      context.arc(star.x * node.width, star.y * node.height, star.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    for (const planet of planets) {
      planet.y = (planet.y - planet.speed * step + 1) % 1;
      // Start and end just off screen, so a planet never pops in or out.
      drawPlanet(context, planet, planet.x * node.width, planet.y * (node.height + 60) - 30, colours[planet.colour]);
    }
    nextComet -= step;
    if (!comet && nextComet <= 0) {
      const direction = Math.random() < 0.5 ? -1 : 1;
      comet = {
        x: between(0.15, 0.85) * node.width, y: between(0, 0.4) * node.height,
        vx: direction * between(320, 520), vy: between(130, 240), life: 1.6,
        colour: colours[`star-${Math.random() < 0.5 ? "blue" : "yellow"}`],
      };
    }
    if (comet) {
      comet.x += comet.vx * step;
      comet.y += comet.vy * step;
      comet.life -= step;
      drawComet(context, comet);
      if (comet.life <= 0) {
        comet = null;
        nextComet = between(...COMET_GAP_s);
      }
    }
    frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);
  return node;
}

function sync() {
  const wanted = settings().particles && motionAllowed();
  if (wanted && !sky) sky = drift();
  else if (!wanted && sky) {
    cancelAnimationFrame(frame);
    sky.remove();
    sky = null;
  }
}

export function confetti() {
  if (!settings().confetti || !motionAllowed() || document.querySelector(".confetti")) return;
  const node = canvas("confetti");
  const context = node.getContext("2d");
  const colours = ["#ffc857", "#6fd18f", "#5ad1e6", "#f2545b", "#b58cff"];
  const pieces = Array.from({ length: 140 }, (_, i) => ({
    x: node.width / 2, y: node.height * 0.35,
    vx: (Math.random() - 0.5) * 14, vy: Math.random() * -11 - 2, colour: colours[i % colours.length],
  }));
  const started = performance.now();
  const draw = (time) => {
    context.clearRect(0, 0, node.width, node.height);
    for (const piece of pieces) {
      piece.x += piece.vx;
      piece.y += piece.vy;
      piece.vy += 0.35;
      piece.vx *= 0.99;
      context.fillStyle = piece.colour;
      context.fillRect(piece.x, piece.y, 7, 11);
    }
    if (time - started < 2200) requestAnimationFrame(draw);
    else node.remove();
  };
  requestAnimationFrame(draw);
}

addEventListener("settings-changed", sync);
sync();
