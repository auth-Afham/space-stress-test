// The owner's welcome note: shown once in each browser, and again from the footer.
const KEY = "welcome-seen";
export const GITHUB = "https://github.com/auth-Afham";

function node(tag, text = "", className = "") {
  const created = document.createElement(tag);
  created.textContent = text;
  if (className) created.className = className;
  return created;
}

function link(text, href, className = "button") {
  const anchor = node("a", text, className);
  anchor.href = href;
  if (href.startsWith("http")) {
    anchor.target = "_blank";
    anchor.rel = "noopener";
  }
  return anchor;
}

export function showWelcome() {
  if (document.querySelector("dialog.welcome")) return;
  const dialog = node("dialog", "", "welcome");
  dialog.lang = "en";
  dialog.setAttribute("aria-labelledby", "welcome-title");
  const title = node("h2", "Welcome. I'm glad you're here!");
  title.id = "welcome-title";
  const links = node("div", "", "links");
  links.append(link("See my progress", "/progress.html"), link("GitHub activity", GITHUB));
  const close = node("button", "Start exploring", "primary");
  close.type = "button";
  close.autofocus = true;
  close.addEventListener("click", () => dialog.close());
  const actions = node("div", "", "actions");
  actions.append(close);
  const body = node("div");
  body.append(
    title,
    node("p", "I'm Afham. Space Stress Test is my demonstration project. I use it to show my work and to practise reviewing code as I build up my career skills. Employers and curious visitors are equally welcome."),
    node("p", "Today it's a demo and nothing is sold. If I work hard enough, one day (not soon, but I'm optimistic) it could become a real service. First I need to sharpen my advanced skills and knowledge, until this is a place that deserves people coming back."),
    node("p", "I build it with AI assistance. What I'm working on is understanding it, testing it and making it better. My progress page shows how far my reviews and study have really got."),
    links,
    node("p", "Thanks for stopping by. Go on, make something fly!", "sign"),
    actions,
  );
  dialog.append(body);
  dialog.addEventListener("close", () => {
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      // Without storage it isn't shown automatically at all, so there is nothing to remember.
    }
    dialog.remove();
  });
  document.body.append(dialog);
  dialog.showModal();
}

// Only where "seen" can be remembered, so it can never nag on every page.
function firstVisit() {
  try {
    if (localStorage.getItem(KEY)) return false;
    localStorage.setItem(`${KEY}-test`, "1");
    localStorage.removeItem(`${KEY}-test`);
    return true;
  } catch {
    return false;
  }
}

document.addEventListener("click", (event) => {
  if (event.target.closest?.("[data-welcome]")) showWelcome();
});
if (location.pathname !== "/admin.html" && firstVisit()) showWelcome();
