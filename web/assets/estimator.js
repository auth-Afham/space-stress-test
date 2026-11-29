const inputs = ["runs", "minutes", "cores", "rate"].map((id) => document.getElementById(id));
const result = document.getElementById("estimate");

function update() {
  const values = inputs.map((input) => (input.value === "" ? NaN : Number(input.value)));
  if (values.some((value) => !Number.isFinite(value) || value < 0 || value > 1e9)) {
    result.textContent = "Enter a number from 0 to 1,000,000,000 in every box.";
    return;
  }
  const [runs, minutes, cores, rate] = values;
  const coreHours = (runs * minutes * cores) / 60;
  const format = (value) => value.toLocaleString("en", { maximumFractionDigits: 2 });
  result.textContent = `${format(coreHours)} core-hours, about ${format(coreHours * rate)} per month (estimate only)`;
}

for (const input of inputs) input.addEventListener("input", update);
document.querySelector("form").addEventListener("submit", (event) => event.preventDefault());
update();
