# space-stress-test
[![Tests](https://github.com/auth-Afham/space-stress-test/actions/workflows/test.yml/badge.svg)](https://github.com/auth-Afham/space-stress-test/actions/workflows/test.yml)

A portfolio project: a website of in-browser space-engineering challenges (beams, rovers, drones, orbits) with a tested Python solver library, a FastAPI backend, a report explainer, a live space weather page and a solar storm model published with its test results. **Live demo: <https://space-stress-test.pages.dev>**

![Home page of Space Stress Test](docs/screenshot-home.png)

![Space weather page with a chart of solar wind speed](docs/screenshot-spaceweather.png)

Built by [Afham](https://github.com/auth-Afham) with AI assistance, to practise Python, testing, cloud deployment and code review. It is also the start of a planned stress-testing service for space hardware designs (no rockets); the roadmap is in [SPEC.md](SPEC.md) and the plan is not built yet.

**Highlights**

- **Spacecraft design:** twelve challenges backed by tested first-order models: satellites, telescopes and deep-space radio links (`solvers/space.py`), a cantilever beam under load, rover tip-over on slopes, and Mars rotorcraft hover. Each solver is checked against hand-worked answers in pytest (278 tests).
- **Report explainer:** reads a structural report, rejects one whose margins or pass/fail result contradict each other, and explains why a design failed. It is built from code first, and a language model is opt-in.
- **CRUD back office:** a FastAPI admin API with create, read and update for news posts, a ledger and sales leads, stored in SQLite. It is key-protected, fails closed, and rate-limits wrong keys.
- **Delivery:** a vanilla-JS site in English, Malay and Japanese, CI/CD (tests, then deploys), a Cloudflare Pages frontend, a separate Render API, and a health endpoint.
- **Space weather:** `stormwatch/` pulls NOAA's solar-wind and Kp feeds, parses them defensively and publishes them to the [Space weather page](https://space-stress-test.pages.dev/spaceweather.html). A scheduled GitHub Actions job refreshes it about every 6 hours. It also has a [storm forecast page](https://space-stress-test.pages.dev/stormforecast.html) with a drag-based model of when a coronal mass ejection would reach Earth, run as a seeded ensemble and checked against numerical integration. Against 32 real events from 2024 its mean error is 12.4 hours, only slightly better than guessing the average (13.8 hours). In a test on 2023 planned in advance, adding the measured wind did not help, and the model did not beat guessing the average. Its uncertainty range is too narrow. Details in [stormwatch/README.md](stormwatch/README.md).
- **Parallel computing practice:** `hpc/` runs an earthquake Monte Carlo and an RK4 asteroid-flyby integrator on public USGS and NASA/JPL data, with tests. Measured on a laptop with `multiprocessing`: 1.56x on 4 workers for the Monte Carlo, and slower in parallel for small-file parsing. Details in [hpc/README.md](hpc/README.md).
- **Roadmap, not built yet:** a real meshing and finite-element worker (Gmsh and CalculiX behind a job queue), and a better storm model, with per-event wind speed and CME direction. There is no cluster-scale computing in this project.

Licence: all rights reserved, so the code is here to read, not to reuse. See [LICENSE](LICENSE).

**Status:** a website with twelve in-browser challenges, demo accounts and a simulated checkout, and the report explainer. There is no meshing or finite element solver yet, so this cannot analyse an uploaded design.

## Website

```powershell
uv run uvicorn api.main:app --reload
```

Open <http://127.0.0.1:8000>. The first load downloads Python into the browser, so it needs an internet connection. No `API_KEY` is needed for the website. Add `?tv=1` to an address for larger text.

To add a challenge, edit `challenges/challenges.json` and add its solutions to `tests/test_challenges.py`.

A new challenge of an existing kind needs a picture in `web/assets/img/<id>.svg` and an entry in
`web/data/matrix.json`. A new kind also needs a model in `solvers/` and a 3D model in `web/assets/view.js`.

Accounts and payments are demonstrations that live in the visitor's browser. Do not treat them as security.

## Design concept

[Voyager ship design board](docs/voyager-ship-design.png): a story-driven concept sketch for where the project could go. It is fiction and planning, not something that is built.

## Licences

The code is all rights reserved (see [LICENSE](LICENSE)). Fonts in `web/assets/fonts/` are under the SIL Open Font License; keep the licence files beside them.

## Deployment

- **Website:** <https://space-stress-test.pages.dev>, on Cloudflare Pages. It serves everything in `web/`, including the solver files the in-browser Python runner loads from `/py/`. A GitHub Actions workflow copies those files into `web/py/` at deploy time (`tools/stage_browser_files.py`) and redeploys on every push that changes the site or the solvers.
- **API:** <https://space-stress-test.onrender.com>, on Render's free tier, so the first call after idle can take about a minute. With `PRODUCTION=1` it serves only the API: the website and the interactive API docs are switched off, and `/` returns a pointer to the website.
- **Admin ledger:** stored in Cloudflare D1 (`space-stress-test-ledger`) when `CF_ACCOUNT_ID`, `D1_DATABASE_ID` and `D1_API_TOKEN` are all set on the API, so it survives redeploys. Without them it is a local SQLite file, which Render's free tier wipes. The token needs only the account permission D1 Edit. The schema is in `migrations/` (`wrangler d1 execute space-stress-test-ledger --remote --file=migrations/0001_ledger.sql`). The request log always stays local.
- **Link between them:** Cloudflare Pages Functions in `functions/` forward `/api/*` and `/health` to Render.
- **Locally:** without `PRODUCTION`, `uv run uvicorn api.main:app --reload` serves the website and the API together.

## Run

Needs [uv](https://docs.astral.sh/uv/). On Windows without `make`, use the commands below.

```powershell
uv run pytest
uv run python -m reports.cli reports/examples/example_report.json "Why did it fail?"
uv run python -m reports.cli reports/examples/example_report.json    # interactive
```

API:

```powershell
$env:API_KEY = "choose-a-key"
uv run uvicorn api.main:app --reload    # docs at http://127.0.0.1:8000/docs (hidden when PRODUCTION is set)
```

`POST /reports/explain` takes `{"report": {...}, "question": "...", "use_llm": false}` with an `X-API-Key` header.

## Language model (optional)

Set `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`), then use `--llm` or `"use_llm": true`. This sends the report facts and your question to Google, so don't use it on designs you can't share.

The example report holds invented test values. It is not a solver result.

## Admin page

```powershell
$env:ADMIN_KEY = "choose-at-least-12-characters"
uv run uvicorn api.main:app --reload
```

Open <http://127.0.0.1:8000/admin.html>. Community updates written there appear on the News page.
The ledger (which holds those posts), leads, service states and request log are kept in
`private/admin.db`, which git ignores, so back it up yourself. One shared key can't show who did
something, and the ledger only detects casual tampering: keep a copy of its latest hash elsewhere.
Don't expose the admin page on a network without HTTPS.

Easter eggs are listed in `docs/EASTER_EGGS.md`.

## Code reading tracker

```powershell
uv run python tools/sync_review_tracker.py
```

Updates `private/trackers.xlsx` (git ignores it) and `web/data/progress.json`, which the site's
Progress page shows. The page gets counts only, never your notes. Close the workbook in Excel first.

1. Run the command to refresh the file list and line counts.
2. Read some code, then add a row in **Reading Log**: date, file, line range, minutes and what you found.
3. Check **Code Dashboard** for today's lines, your streak and coverage.

Use "Re-read" for lines you have logged before. Targets are the yellow cells on the dashboard.

**Study Plan** lists each idea in the learning matrix with a task to do without help. Set your level
(0 to 4) only after doing the task, and note the evidence. Run the command again, then commit
`web/data/progress.json` to publish the new numbers.

