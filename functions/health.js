// The status page's "This server" check must reach the real backend, not the static site's fallback page.
const BACKEND = "https://space-stress-test.onrender.com";

export async function onRequest({ request }) {
  return fetch(new Request(BACKEND + "/health", request));
}
