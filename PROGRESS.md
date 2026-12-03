# Progress

## 2026-12-03: deployment, space weather and parallel practice
**Done**
- Live: website on Cloudflare Pages, API-only on Render, tests and deploys in GitHub Actions. Repository public.
- Pyodide self-hosted; a warning for browsers with the JavaScript speed-up off.
- `hpc/` practice scripts with tests. `stormwatch/` feed, chart page, 6-hourly refresh and a CME drag-model ensemble.

- Admin ledger can be stored in Cloudflare D1; database and schema created, awaiting the API token on Render.

**Not started or blocked**
- Phase 0 worker, job queue and solver container: on hold, because this machine lacks the storage for Docker.
- Storm model checked on 32 events from 2024 (one missed event added) and, in a pre-planned test, 23 from 2023: measured wind did not help, and the model does not clearly beat a simple average (see stormwatch/README.md).

**Next:** if the storm model is taken further, test whether CME direction and width add anything, with the plan committed first.

## 2026-11-29: report explainer
**Done**
- Report format with consistency checks (`reports/schema.py`).
- Code-built explainer, terminal chat and `POST /reports/explain`.
- Optional language-model answers with a number check.
- 19 tests pass. The Gemini call itself has not been run against the live API.

**Not started**
- Phase 0: `worker/`, `solvers/`, `materials/`, `benchmarks/`, job queue, worker Dockerfile, sample job.
- Phase 1 and later. No acceptance test from the brief has been run.

**Blockers on this machine:** Docker, Gmsh and CalculiX were not found.

**Next:** install Docker, then finish Phase 0 and start Phase 1 with the cantilever benchmark.

## 2026-11-29: first web release
**Done**
- Home, challenge, roadmap, FAQ and about pages with shared header and footer.
- Cantilever challenge: code editor, in-browser Python, results, 3D view, sliders.
- 58 unit tests pass. 54 browser checks passed in headless Edge at desktop and phone sizes, after moving code to the left and results to the bottom right.

**Not tested:** other browsers, real phones, screen readers.

**Not done:** public hosting. The site needs the FastAPI server, or a build step for static hosting.

## 2026-11-29: second web release
**Done**
- Challenge list with four challenges (three beam, one rover) and saved progress.
- Half-and-half or single view with switchers; TV mode.
- Products, pricing, status and support pages; rule-based helper.
- 91 unit tests pass. 306 browser checks passed in headless Edge from 390 px to 3840 px wide, with TV mode off and on.

**Not tested:** a real television or its browser, TV remote control, other browsers, real phones, screen readers.

**Not done:** public hosting; accounts, privacy notice and language switcher (R3).

## 2026-11-29: third web release
**Done**
- Shared header and footer with dropdowns, icons, new challenge toolbar and switchers.
- Automatic TV detection.
- Four illustrative plans with comparison and estimator.
- Device-only profile, share cards, resources, easter eggs, draft privacy notice and terms.
- 97 unit tests pass. 2204 browser checks passed in headless Edge, including simulated TV browser names.

**Not tested:** a real television, TV remote, other browsers, real phones, screen readers.

## 2026-11-29: fourth web release
**Done**
- New header and footer designs, side-by-side plans, pictures and more icons.
- Explained refusals and load failures; design comparison; partial Malay.
- Code reading tracker (`tools/sync_review_tracker.py`).

**Not done:** accounts, bot management, reviews, careers, full translation, public hosting.

**Not tested:** a real television, other browsers, real phones, screen readers. The Malay text has not been checked by a fluent reviewer.

## 2026-11-29: fifth web release
**Done**
- Six more challenges (beginner structure, orbit, solar power, two telescopes, deep-space radio), each explained simply.
- Demo registration and sign-in, customisable profile, simulated checkout and enquiry.
- Longer home page, learning matrix, glossary and formula sheet, Japanese, calmer footer.

**Not done:** real accounts or payments, bot management, reviews, careers, full translation, public hosting.

**Not tested:** a real television, other browsers, real phones, screen readers. Malay and Japanese text has not been checked by fluent readers.

## 2026-11-29: sixth web release
**Done**
- Two Mars drone challenges, themes, sound, particles, improved 3D lighting.
- List search, filters and groups; challenge picker; statistics; settings; news; admin; Billplz-style demo.

**Not done:** reviews and careers pages, real accounts and payments, public hosting, automatic tests on push.

**Not tested:** a real television, other browsers, real phones, screen readers. Sound was checked for starting and stopping, not listened to.

## 2026-11-29: seventh web release
**Done**
- New visual identity, rebuilt home page, redesigned challenge tabs, controls, picker and sliders.
- Coloured sky, mascot, continuing music, welcome note, progress page, community updates, pagination, study plan.
- Footer with ownership and credits; theme and language buttons the same size.
- 278 unit tests pass. 1774 browser checks of new features and layout, and 70 checks of earlier flows, passed in headless Edge.

**Not tested:** a real television, other browsers (bevelled corners and sliders may differ), real phones, screen readers. Sound was checked by program state, not by ear.

**Not done:** public hosting, so visitors cannot reach the site yet; reviews and careers pages; real accounts and payments; automatic tests on push. New Malay and Japanese text needs a fluent reader.
