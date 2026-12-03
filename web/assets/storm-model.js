// The drag-based CME model, the same equations as stormwatch/forecast.py (a test compares the two).
// No page code here, so it can run in Node as well.

export const SOLAR_RADIUS_KM = 695700;
export const AU_KM = 149597870.7;
export const DISTANCE_KM = AU_KM - 20 * SOLAR_RADIUS_KM;
export const GAMMA_PER_KM = 0.5e-7;
export const DEFAULT_WIND_KM_S = 400;
const SPEED_SIGMA = 0.1; // relative spread of the CME speed (assumed)
const GAMMA_LOG_SIGMA = 0.5; // spread of ln(gamma) (assumed)
const WIND_SIGMA_KM_S = 50; // spread of the wind speed (assumed)

export function travelled(seconds, speed, wind, gamma) {
  const difference = speed - wind;
  const sign = difference >= 0 ? 1 : -1;
  return (sign / gamma) * Math.log1p(sign * gamma * difference * seconds) + wind * seconds;
}

export function speedAt(seconds, speed, wind, gamma) {
  const difference = speed - wind;
  return difference / (1 + gamma * Math.abs(difference) * seconds) + wind;
}

// Seconds to cover the distance, by bisection.
export function transitTime(speed, wind, gamma, distance = DISTANCE_KM) {
  if (!(speed > 0 && wind > 0 && gamma > 0)) throw new RangeError("speeds and drag must be positive");
  let low = 0;
  let high = distance / Math.min(speed, wind);
  for (let step = 0; step < 60; step += 1) {
    const middle = (low + high) / 2;
    if (travelled(middle, speed, wind, gamma) < distance) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

// A small seeded generator, so the same inputs always give the same range.
function generator(seed) {
  let state = seed >>> 0;
  const uniform = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return () => Math.sqrt(-2 * Math.log(1 - uniform())) * Math.cos(2 * Math.PI * uniform());
}

function percentile(sorted, share) {
  const at = (sorted.length - 1) * share;
  const below = Math.floor(at);
  return sorted[below] + (sorted[Math.ceil(at)] - sorted[below]) * (at - below);
}

// Arrival hours from perturbed runs: the 10th, 50th and 90th percentiles.
export function ensemble(speed, wind, gamma, { members = 4000, seed = 42, distance = DISTANCE_KM } = {}) {
  const normal = generator(seed);
  const hours = [];
  for (let i = 0; i < members; i += 1) {
    const v = Math.max(speed + normal() * SPEED_SIGMA * speed, 100);
    const w = Math.max(wind + normal() * WIND_SIGMA_KM_S, 200);
    const g = gamma * Math.exp(normal() * GAMMA_LOG_SIGMA);
    hours.push(transitTime(v, w, g, distance) / 3600);
  }
  hours.sort((a, b) => a - b);
  return { low: percentile(hours, 0.1), median: percentile(hours, 0.5), high: percentile(hours, 0.9), members };
}
