// The signed-in demo profile: progress, customisation, saved code, share cards, plan and data.
import { ACCENTS, AccountError, SHAPES, avatarNode, current, signInAddress, signOut, update } from "/assets/account.js";
import { activity, streak } from "/assets/activity.js";
import { LEVELS, codeKey, element, loadChallenges, read, solvedKey } from "/assets/catalog.js";
import { activityGrid, bars, tiles } from "/assets/charts.js";
import { download, downloadData, eraseData } from "/assets/data.js";
import { planName } from "/assets/plans-data.js";
import { initSwitcher } from "/assets/tabs.js";

const FIRST_RELEASE_KEY = "challenge-1-code";
const PICTURE_SIZE = 192;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const PRESETS = [
  { name: "Rocket", symbol: "🚀", colour: "#2447a6" },
  { name: "Satellite", symbol: "🛰️", colour: "#0f766e" },
  { name: "Telescope", symbol: "🔭", colour: "#6d28d9" },
  { name: "Planet", symbol: "🪐", colour: "#c2410c" },
];
const CAPTIONS = {
  beam: ["My bracket is still a work in progress. So am I.", "My bracket survived. Engineers may now exhale.", "My bracket survived, and lost weight doing it."],
  rover: ["My rover chose to lie down.", "My rover did not fall over. A proud day.", "My rover stayed upright without even spreading out."],
  orbit: ["My satellite is still looking for its parking spot.", "My satellite found its spot in the sky.", "Parked within a minute. Valet service available."],
  power: ["My satellite ran out of battery.", "The lights stayed on.", "Fully powered on very small panels."],
  telescope: ["Everything is still a bit blurry.", "My telescope sees clearly now.", "Sharp view, small mirror."],
  link: ["Hello? Can anyone hear me out there?", "My call home got through.", "Phoned home on a very small battery."],
  lift: ["My Mars drone is still firmly on the ground.", "I flew on Mars. Briefly. Virtually.", "Airborne on Mars with small rotors."],
  hover: ["My drone ran out of puff.", "My drone stayed up on Mars.", "Long hover, light drone."],
};
const STATE = ["NOT SOLVED YET", "SOLVED", "SOLVED WITH BONUS"];

const $ = (selector) => document.querySelector(selector);
let challenges = [];
let draftPicture = "";

if (!current()) location.replace(signInAddress(location.pathname + location.hash));

const savedCode = (id) => read(codeKey(id)) ?? (id === "bracket-stiffness" ? read(FIRST_RELEASE_KEY) : null);
const level = (id) => ["passed", "bonus"].indexOf(read(solvedKey(id))) + 1; // 0 none, 1 passed, 2 bonus
const address = (id) => `/challenge.html?id=${encodeURIComponent(id)}`;

function showError(message) {
  $("#error").textContent = message;
  $("#error").hidden = !message;
}

function save(changes) {
  showError("");
  try {
    update(changes);
    return true;
  } catch (problem) {
    if (!(problem instanceof AccountError)) console.error(problem);
    showError(problem instanceof AccountError ? problem.message : "The change couldn't be saved.");
    return false;
  }
}

function showHeader() {
  const user = current();
  if (!user) return;
  $("#avatar").replaceChildren(avatarNode(user, "large"));
  $("#name").textContent = user.name;
  $("#bio").textContent = user.bio || "No description yet. Add one under Customise.";
  $("#plan-badge").textContent = `${planName(user.plan)} plan (demo)`;
  $("#since").textContent = `Member since ${user.created}`;
}

function item(challenge, detail, ...extra) {
  const row = element("li", "", "card");
  const heading = element("h2");
  const link = element("a", challenge.title);
  link.href = address(challenge.id);
  heading.append(link);
  row.append(heading, element("p", detail, "muted"), ...extra);
  return row;
}

function showProgress() {
  const solved = challenges.filter((challenge) => level(challenge.id)).length;
  $("#summary").textContent = `${solved} of ${challenges.length} challenges solved.`;
  $("#progress-list").replaceChildren(
    ...challenges.map((challenge) => {
      const text = ["Not started", "✔ Solved", "★ Solved with bonus"][level(challenge.id)];
      return item(challenge, !level(challenge.id) && savedCode(challenge.id) !== null ? "In progress" : text);
    }),
  );
}

function showSaved() {
  const rows = challenges
    .filter((challenge) => savedCode(challenge.id) !== null)
    .map((challenge) => {
      const button = element("button", "Delete this code");
      button.type = "button";
      button.addEventListener("click", () => {
        if (!confirm(`Delete your saved code for "${challenge.title}"?`)) return;
        try {
          localStorage.removeItem(codeKey(challenge.id));
          if (challenge.id === "bracket-stiffness") localStorage.removeItem(FIRST_RELEASE_KEY);
        } catch {
          showError("This browser is blocking storage.");
        }
        refresh();
      });
      return item(challenge, `${savedCode(challenge.id).split("\n").length} lines saved`, button);
    });
  $("#saved-list").replaceChildren(
    ...(rows.length ? rows : [element("li", "No saved code yet. Edit a challenge and it appears here.")]),
  );
}

function showStats() {
  const days = activity();
  const runs = Object.values(days).reduce((sum, day) => sum + day.runs, 0);
  const solved = challenges.filter((challenge) => level(challenge.id));
  const group = (title, names, field) =>
    bars(title, names.map((name) => {
      const members = challenges.filter((challenge) => challenge[field] === name);
      return [name, members.filter((challenge) => level(challenge.id)).length, members.length];
    }));
  $("#stats").replaceChildren(
    tiles([
      ["Runs", runs],
      ["Solved", `${solved.length} of ${challenges.length}`],
      ["With bonus", challenges.filter((challenge) => level(challenge.id) === 2).length],
      ["Day streak", streak(days)],
    ]),
    activityGrid(days),
    group("Solved, by level", LEVELS, "level"),
    group("Solved, by topic", [...new Set(challenges.map((challenge) => challenge.topic))], "topic"),
    element("p", "Counted from runs you start, in this browser, since this feature was added.", "muted"),
  );
}

/* ---------- Customise ---------- */

function choices(container, name, values, chosen) {
  container.replaceChildren(
    ...values.map((value) => {
      const label = element("label", "", "check");
      const input = element("input");
      Object.assign(input, { type: "radio", name, value, checked: value === chosen });
      const swatch = name === "accent" ? element("span", "", `swatch ${value}`) : "";
      label.append(input, swatch, element("span", value[0].toUpperCase() + value.slice(1)));
      return label;
    }),
  );
}

function presetPicture({ symbol, colour }) {
  const canvas = element("canvas");
  canvas.width = canvas.height = PICTURE_SIZE;
  const context = canvas.getContext("2d");
  context.fillStyle = colour;
  context.fillRect(0, 0, PICTURE_SIZE, PICTURE_SIZE);
  context.font = `${PICTURE_SIZE * 0.55}px system-ui, sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(symbol, PICTURE_SIZE / 2, PICTURE_SIZE / 2 + 6);
  return canvas.toDataURL("image/png");
}

async function shrink(file) {
  if (!file.type.startsWith("image/")) throw new AccountError("That file isn't a picture. Choose a PNG or JPEG.");
  if (file.size > MAX_UPLOAD_BYTES) throw new AccountError("That picture is over 5 MB. Choose a smaller one.");
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new AccountError("That picture couldn't be opened. Try a PNG or JPEG.");
  }
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = element("canvas");
  canvas.width = canvas.height = PICTURE_SIZE;
  canvas
    .getContext("2d")
    .drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, PICTURE_SIZE, PICTURE_SIZE);
  return canvas.toDataURL("image/jpeg", 0.85);
}

function setPicture(picture) {
  draftPicture = picture;
  save({ avatar: picture });
}

function fillCustomise() {
  const user = current();
  const form = $("#customise-form");
  form.elements.name.value = user.name;
  form.elements.bio.value = user.bio ?? "";
  draftPicture = user.avatar ?? "";
  choices($("#shapes"), "shape", SHAPES, user.shape);
  choices($("#accents"), "accent", ACCENTS, user.accent);
  $("#presets").replaceChildren(
    ...PRESETS.map((preset) => {
      const button = element("button", preset.symbol, "preset");
      button.type = "button";
      button.title = preset.name;
      button.setAttribute("aria-label", `Use the ${preset.name.toLowerCase()} picture`);
      button.addEventListener("click", () => setPicture(presetPicture(preset)));
      return button;
    }),
  );
}

$("#upload").addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  showError("");
  try {
    setPicture(await shrink(file));
  } catch (problem) {
    showError(problem instanceof AccountError ? problem.message : "The picture couldn't be used.");
  }
  event.target.value = "";
});
$("#remove-picture").addEventListener("click", () => setPicture(""));
$("#customise-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target;
  const name = form.elements.name.value.trim();
  if (!name) {
    showError("Enter a display name of 1 to 40 characters.");
    return;
  }
  const ok = save({
    name,
    bio: form.elements.bio.value.trim().slice(0, 160),
    shape: form.elements.shape.value,
    accent: form.elements.accent.value,
    avatar: draftPicture,
  });
  $("#saved-note").textContent = ok ? "Saved." : "";
});

/* ---------- Plan ---------- */

function showPlan() {
  const user = current();
  const now = $("#plan-now");
  const change = element("a", user.plan === "learner" ? "See plans" : "Change plan", "button primary");
  change.href = "/pricing.html";
  const actions = element("div", "", "actions");
  actions.append(change);
  if (user.plan !== "learner") {
    const cancel = element("button", "Cancel demo plan");
    cancel.type = "button";
    cancel.addEventListener("click", () => {
      if (confirm("Cancel the demo plan and go back to Learner?")) save({ plan: "learner" });
    });
    actions.append(cancel);
  }
  const billed = user.plan === "learner" ? "Free" : `Billed ${user.period === "year" ? "yearly" : "monthly"} (simulated)`;
  now.replaceChildren(element("h2", `${planName(user.plan)} plan`), element("p", billed, "muted"), actions);

  if (user.orders?.length) {
    const table = element("table");
    const add = (cells, tag = "td") => {
      const row = table.insertRow();
      for (const text of cells) row.append(element(tag, text));
    };
    add(["Order", "Date", "Plan", "Amount", "Method", "Result"], "th");
    for (const order of [...user.orders].reverse()) {
      add([order.id, order.date, planName(order.plan), `RM ${order.amountRM}`, order.method, order.result]);
    }
    $("#orders").replaceChildren(table);
  } else {
    $("#orders").replaceChildren(element("p", "No demo orders yet."));
  }
  $("#enquiries").replaceChildren(
    ...(user.enquiries?.length
      ? user.enquiries.map((entry) => {
          const row = element("li", "", "card");
          row.append(element("p", `${entry.date} · ${entry.organisation} · ${entry.learners} learners`),
            element("p", entry.message || "No message.", "muted"), element("p", "Saved here only. Nothing was sent.", "muted"));
          return row;
        })
      : [element("li", "No enquiries.")]),
  );
}

/* ---------- Share card ---------- */

function wrap(context, text, width) {
  const lines = [""];
  for (const word of text.split(" ")) {
    const attempt = `${lines.at(-1)} ${word}`.trim();
    if (context.measureText(attempt).width <= width || !lines.at(-1)) lines[lines.length - 1] = attempt;
    else lines.push(word);
  }
  return lines;
}

function drawCard() {
  const challenge = challenges.find((entry) => entry.id === $("#share-challenge").value);
  if (!challenge) return;
  const state = level(challenge.id);
  const caption = CAPTIONS[challenge.kind][state];
  const canvas = $("#card");
  const context = canvas.getContext("2d");
  const { width, height } = canvas;

  context.fillStyle = "#0e1424";
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#cfd9ff";
  for (let i = 0; i < 90; i += 1) {
    // Fixed pseudo-random star positions, so the card looks the same every time.
    context.fillRect((i * 137.5) % width, (i * 89.3 + i * i * 3.1) % height, (i % 3) + 1, (i % 3) + 1);
  }
  context.strokeStyle = "#3a4a86";
  context.lineWidth = 3;
  for (const radius of [150, 240, 330]) {
    context.beginPath();
    context.arc(width - 80, 90, radius, 0, Math.PI * 2);
    context.stroke();
  }

  context.textBaseline = "alphabetic";
  context.fillStyle = "#93b0ff";
  context.font = "600 34px system-ui, Arial, sans-serif";
  context.fillText("SPACE STRESS TEST", 70, 90);
  context.fillStyle = "#ffffff";
  context.font = "700 70px system-ui, Arial, sans-serif";
  wrap(context, caption, width - 140).forEach((line, index) => context.fillText(line, 70, 230 + index * 86));
  context.fillStyle = state ? "#6fd18f" : "#ff8a80";
  context.font = "700 38px system-ui, Arial, sans-serif";
  context.fillText(STATE[state], 70, 470);
  context.fillStyle = "#a3abb7";
  context.font = "30px system-ui, Arial, sans-serif";
  context.fillText(`Challenge: ${challenge.title}`, 70, 525);
  const who = $("#share-name").checked ? `${current().name} · ` : "";
  context.fillText(`${who}Self-reported · demonstration project`, 70, 575);
  canvas.setAttribute("aria-label", `${caption} ${STATE[state]}: ${challenge.title}`);
}

function refresh() {
  if (!current()) return;
  showHeader();
  showProgress();
  showStats();
  showSaved();
  showPlan();
  drawCard();
}

$("#share-challenge").addEventListener("change", drawCard);
$("#share-name").addEventListener("change", drawCard);
$("#download").addEventListener("click", () => {
  $("#card").toBlob((blob) => blob && download(blob, `space-stress-test-${$("#share-challenge").value}.png`));
});
$("#export").addEventListener("click", downloadData);
$("#erase").addEventListener("click", () => {
  if (!confirm("Delete your demo account, saved code and progress from this browser?")) return;
  if (eraseData()) location.assign("/login.html?tab=register");
  else $("#data-status").textContent = "This browser is blocking storage.";
});
$("#signout").addEventListener("click", () => {
  signOut();
  location.assign("/login.html");
});

if (current()) {
  addEventListener("account-changed", () => {
    if (!current()) return; // signing out: the page is about to change
    showHeader();
    showPlan();
    drawCard();
  });
  document.querySelector("main").hidden = false;
  fillCustomise();
  showHeader();
  initSwitcher($("#views"));
  const wanted = location.hash.slice(1);
  if (wanted) $(`#views [data-pane="${CSS.escape(wanted)}"]`)?.click();
  loadChallenges()
    .then((loaded) => {
      challenges = loaded;
      $("#share-challenge").replaceChildren(...challenges.map((c) => new Option(c.title, c.id)));
      refresh();
    })
    .catch((problem) => {
      console.error(problem);
      $("#summary").textContent = "The challenges couldn't load. Reload the page to try again.";
      showPlan();
    });
}
