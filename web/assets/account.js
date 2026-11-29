// DEMO accounts, kept only in this browser. This is not real authentication: anyone with access
// to the browser can read or change the stored data. No password is ever stored as typed.
const ACCOUNTS = "accounts";
const SESSION = "session";
const HASH_ROUNDS = 100_000;
export const MIN_PASSWORD = 8;
export const ACCENTS = ["blue", "teal", "purple", "orange", "pink"];
export const SHAPES = ["circle", "rounded", "square"];
export const DEMO_USER = { name: "Demo Explorer", email: "demo@example.com", password: "demo-password" };

export class AccountError extends Error {}

function readAll() {
  try {
    const stored = JSON.parse(localStorage.getItem(ACCOUNTS) ?? "{}");
    return stored && typeof stored === "object" ? stored : {};
  } catch {
    return {};
  }
}

function writeAll(accounts) {
  try {
    localStorage.setItem(ACCOUNTS, JSON.stringify(accounts));
  } catch {
    throw new AccountError("This browser is blocking or has run out of storage, so the account can't be saved.");
  }
}

const normalise = (email) => String(email).trim().toLowerCase();

async function hash(password, saltHex) {
  if (!globalThis.crypto?.subtle) {
    throw new AccountError("Sign-in needs a secure address (https, or localhost on this computer).");
  }
  const salt = Uint8Array.from(saltHex.match(/../g), (pair) => parseInt(pair, 16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: HASH_ROUNDS }, key, 256,
  );
  return Array.from(new Uint8Array(bits), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function publicView(account) {
  if (!account) return null;
  const { hash: _hash, salt: _salt, ...rest } = account;
  return rest;
}

export function current() {
  try {
    const email = localStorage.getItem(SESSION);
    const accounts = readAll();
    return email && Object.hasOwn(accounts, email) ? publicView(accounts[email]) : null;
  } catch {
    return null;
  }
}

function startSession(email) {
  try {
    localStorage.setItem(SESSION, email);
  } catch {
    throw new AccountError("This browser is blocking storage, so you can't stay signed in.");
  }
}

export async function register({ name, email, password }) {
  const cleanName = String(name).trim();
  const key = normalise(email);
  if (!cleanName || cleanName.length > 40) throw new AccountError("Enter a display name of 1 to 40 characters.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(key) || key.length > 100) throw new AccountError("Enter a valid email address.");
  if (password.length < MIN_PASSWORD) throw new AccountError(`Use a password of at least ${MIN_PASSWORD} characters.`);
  const accounts = readAll();
  if (Object.hasOwn(accounts, key)) throw new AccountError("There is already a demo account with this email. Sign in instead.");
  const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  accounts[key] = {
    email: key, name: cleanName, salt, hash: await hash(password, salt), bio: "", avatar: "",
    shape: "circle", accent: "blue", plan: "learner", period: "month", orders: [], enquiries: [],
    created: new Date().toISOString().slice(0, 10),
  };
  writeAll(accounts);
  startSession(key);
}

export async function signIn(email, password) {
  const account = readAll()[normalise(email)];
  // The same message either way, as a real sign-in would do.
  const wrong = "That email and password don't match a demo account in this browser.";
  if (!account || (await hash(password, account.salt)) !== account.hash) throw new AccountError(wrong);
  startSession(account.email);
}

export async function signInDemo() {
  if (Object.hasOwn(readAll(), DEMO_USER.email)) await signIn(DEMO_USER.email, DEMO_USER.password);
  else await register(DEMO_USER);
}

export function signOut() {
  try {
    localStorage.removeItem(SESSION);
  } catch {
    // Nothing to remove when storage is blocked.
  }
  dispatchEvent(new Event("account-changed"));
}

export function update(changes) {
  const user = current();
  if (!user) throw new AccountError("You are signed out. Sign in again.");
  const accounts = readAll();
  accounts[user.email] = { ...accounts[user.email], ...changes, email: user.email };
  writeAll(accounts);
  dispatchEvent(new Event("account-changed"));
}

// Only follow "next" links that stay on this site.
export function safeNext(value, fallback = "/profile.html") {
  if (!value?.startsWith("/")) return fallback;
  const url = new URL(value, location.origin);
  return url.origin === location.origin ? url.pathname + url.search + url.hash : fallback;
}

export const signInAddress = (next) => `/login.html?next=${encodeURIComponent(next)}`;

// A picture, or the first letter of the name.
export function avatarNode(user, className = "") {
  const shape = SHAPES.includes(user.shape) ? user.shape : "circle";
  const picture = typeof user.avatar === "string" && user.avatar.startsWith("data:image/") ? user.avatar : "";
  const node = document.createElement(picture ? "img" : "span");
  node.className = `avatar ${shape} ${className}`.trim();
  if (picture) Object.assign(node, { src: picture, alt: "" });
  else {
    node.textContent = (user.name ?? "?").slice(0, 1).toUpperCase();
    node.setAttribute("aria-hidden", "true");
  }
  return node;
}
