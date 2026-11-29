// Drifting stars behind the page, and a short burst of confetti for a bonus pass.
import { motionAllowed, settings } from "/assets/prefs.js";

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

function drift() {
  const node = canvas("particles");
  const context = node.getContext("2d");
  const stars = Array.from({ length: 70 }, () => ({
    x: Math.random(), y: Math.random(), size: Math.random() * 1.8 + 0.6, speed: Math.random() * 0.00012 + 0.00003,
  }));
  let colour = "";
  let count = 0;
  const draw = () => {
    if (count % 60 === 0) colour = getComputedStyle(document.documentElement).getPropertyValue("--star").trim();
    count += 1;
    context.clearRect(0, 0, node.width, node.height);
    context.fillStyle = colour;
    for (const star of stars) {
      star.y -= star.speed;
      if (star.y < 0) star.y = 1;
      context.beginPath();
      context.arc(star.x * node.width, star.y * node.height, star.size, 0, Math.PI * 2);
      context.fill();
    }
    frame = requestAnimationFrame(draw);
  };
  draw();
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
