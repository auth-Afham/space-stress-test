// How the system works today, shown on the admin page. Update this when the code changes.
export const FLOWS = [
  {
    title: "Running a challenge",
    steps: [
      "The browser loads the page from Cloudflare Pages.",
      "A background worker downloads Python (Pyodide) from the same site, with jsDelivr as fallback.",
      "The worker fetches the solver files from /py/, copied into the site at deploy time.",
      "The visitor's code runs in the worker, on their device. Nothing is sent back.",
      "The page draws results and the 3D view. Progress is saved in the browser.",
    ],
  },
  {
    title: "Sign-up and checkout (simulated)",
    steps: [
      "Account details are hashed and stored in the visitor's browser only.",
      "A plan button opens sign-in if needed, then the checkout page.",
      "Payment steps are acted out in the page. No gateway or bank is contacted.",
      "The simulated order is saved to the browser account.",
    ],
  },
  {
    title: "Writing to the admin ledger",
    steps: [
      "The admin page sends the request with the admin key and an idempotency key.",
      "Cloudflare forwards it to the API on Render, which checks the key, then validates the fields and refuses contact details.",
      "A repeated idempotency key returns the first result; a changed request is refused.",
      "The entry is chained to the previous one with SHA-256 and saved to Cloudflare D1 (or local SQLite when D1 is not configured).",
      "Leads and service states are rebuilt from the ledger when read.",
    ],
  },
  {
    title: "Publishing a community update",
    steps: [
      "The owner writes a post in admin; the page previews it as plain text.",
      "The server checks the key, refuses email addresses and phone numbers, and records a new version in the ledger.",
      "The public /api/posts address returns only posts whose latest version is published.",
      "The News page shows them under Community updates.",
    ],
  },
  {
    title: "Updating the progress page",
    steps: [
      "The owner logs reading and study levels in private/trackers.xlsx.",
      "uv run python -m tools.sync_review_tracker writes counts (no notes) to web/data/progress.json.",
      "Committing that file publishes the new figures with the site.",
    ],
  },
  {
    title: "Report explainer API",
    steps: [
      "A client posts a report and question to /reports/explain with the report API key.",
      "The server rejects reports whose numbers contradict their result.",
      "The answer is built by code. A language model is used only if asked and configured.",
    ],
  },
];

export const INTEGRATIONS = [
  ["Cloudflare Pages", "Website, and forwarding /api to the backend", "Live"],
  ["Render", "FastAPI backend", "Live, sleeps when idle"],
  ["Cloudflare D1", "Admin ledger", "Live"],
  ["NOAA SWPC", "Space weather data, fetched every 6 hours by GitHub Actions", "Live"],
  ["jsDelivr", "3D library, and a fallback for the Python runtime", "Live"],
  ["SQLite on the API server", "Request log", "Temporary, cleared on redeploy"],
  ["Gemini API", "Optional report explanations", "Off unless a key is set"],
  ["GitHub (public repository)", "Source, tests and deployment", "Live"],
  ["FPX, DuitNow, Billplz", "Payment demonstration", "Simulated, not connected"],
  ["Cloud HPC", "Job queue, workers, storage", "Simulated, does not exist"],
  ["Gmsh and CalculiX", "Finite element analysis", "Planned"],
];

export const OPERATIONS = [
  "Change code on your computer.",
  "Run the tests: uv run pytest.",
  "Review the changes, log your reading in the tracker and sync it.",
  "Commit and push to the public GitHub repository.",
  "Pushing to main runs the tests and deploys. Not set up yet: monitoring and backups.",
  "Keep a copy of the ledger's latest hash somewhere else.",
];
