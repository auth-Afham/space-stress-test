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
