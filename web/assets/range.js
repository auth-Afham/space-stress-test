// Tells the stylesheet how far along each slider is (--at, from 0 to 1), to fill its track.
export function paintRange(input) {
  const low = Number(input.min || 0);
  const high = Number(input.max || 100);
  const at = high > low ? (Number(input.value) - low) / (high - low) : 0;
  input.style.setProperty("--at", Math.min(1, Math.max(0, at)));
}

document.addEventListener("input", (event) => {
  if (event.target.matches?.('input[type="range"]')) paintRange(event.target);
});
