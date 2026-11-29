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

function node(tag, text, className = "") {
  const created = document.createElement(tag);
  created.textContent = text;
  created.className = className;
  return created;
}

// The cloud cluster is made up. Its states come from the owner's admin page.
async function showServices() {
  const list = document.getElementById("services");
  try {
    const response = await fetch("/api/status", { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { services } = await response.json();
    list.replaceChildren(
      ...services.map((service) => {
        const item = node("li", "", "card");
        const badge = node("span", `Simulated: ${service.status}`, `badge ${service.status === "operational" ? "pass" : "fail"}`);
        item.append(node("h2", service.name), badge);
        if (service.note) item.append(node("p", service.note, "muted"));
        return item;
      }),
    );
  } catch (error) {
    console.warn(error);
    list.replaceChildren(node("li", "The simulated states couldn't load because this site's server didn't answer.", "card"));
  }
}

const checkAll = () => {
  document.querySelectorAll("[data-check]").forEach(check);
  showServices();
};
document.getElementById("again").addEventListener("click", checkAll);
checkAll();
