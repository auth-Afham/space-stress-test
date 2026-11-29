const TIMEOUT_MS = 8000;

async function check(badge) {
  badge.textContent = "Checking…";
  badge.className = "badge";
  let reachable = false;
  try {
    const url = badge.dataset.check;
    const method = url === "/health" ? "GET" : "HEAD";
    const response = await fetch(url, { method, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
    reachable = response.ok;
  } catch {
    reachable = false;
  }
  badge.textContent = reachable ? "Reachable" : "Not reachable";
  badge.className = `badge ${reachable ? "pass" : "fail"}`;
}

const checkAll = () => document.querySelectorAll("[data-check]").forEach(check);
document.getElementById("again").addEventListener("click", checkAll);
checkAll();
