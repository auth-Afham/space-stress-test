# Progress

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
