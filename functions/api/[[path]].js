// Forwards /api/* to the FastAPI backend on Render; everything else is static from web/.
const BACKEND = "https://space-stress-test.onrender.com";

export async function onRequest({ request }) {
  const url = new URL(request.url);
  return fetch(new Request(BACKEND + url.pathname + url.search, request));
}
