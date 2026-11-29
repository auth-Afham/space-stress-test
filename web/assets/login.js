import { AccountError, current, register, safeNext, signIn, signInDemo } from "/assets/account.js";
import { downloadData, eraseData } from "/assets/data.js";
import { initSwitcher, selectTab } from "/assets/tabs.js";

const $ = (selector) => document.querySelector(selector);
const params = new URLSearchParams(location.search);
const next = safeNext(params.get("next"));
const error = $("#error");

function showError(message) {
  error.textContent = message;
  error.hidden = !message;
}

// Run an account action, explain any failure, and continue to the requested page.
async function attempt(action) {
  showError("");
  const buttons = document.querySelectorAll("form button");
  for (const button of buttons) button.disabled = true;
  try {
    await action();
    location.assign(next);
  } catch (problem) {
    if (!(problem instanceof AccountError)) console.error(problem);
    showError(problem instanceof AccountError ? problem.message : "Something went wrong. Reload the page and try again.");
    for (const button of buttons) button.disabled = false;
  }
}

$("#signin-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const { email, password } = event.target.elements;
  attempt(() => signIn(email.value, password.value));
});

$("#register-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const { name, email, password, confirm, consent } = event.target.elements;
  attempt(async () => {
    if (password.value !== confirm.value) throw new AccountError("The two passwords don't match.");
    if (!consent.checked) throw new AccountError("Tick the box to accept the demo terms and privacy notice.");
    await register({ name: name.value, email: email.value, password: password.value });
  });
});

$("#demo").addEventListener("click", () => attempt(signInDemo));
$("#export").addEventListener("click", downloadData);
$("#erase").addEventListener("click", () => {
  if (!confirm("Delete all demo accounts, saved code and progress from this browser?")) return;
  $("#data-status").textContent = eraseData() ? "Your data was deleted." : "This browser is blocking storage.";
  dispatchEvent(new Event("account-changed"));
});

if (current() && params.get("tab") !== "device") location.replace(next);
initSwitcher($("#views"));
const asked = params.get("tab");
if (asked === "register" || asked === "device") $(`#views [data-pane="${asked}"]`).click();
else selectTab($("#views"), "signin");
for (const tab of document.querySelectorAll("#views button")) tab.addEventListener("click", () => showError(""));
