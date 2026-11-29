# Specification

The original build brief, followed by one addition (the report explainer).

---

You are building the MVP of a space-vehicle design stress-testing service for startups, students and amateurs. Users upload a 3D design (satellite, CubeSat, rover, drone, space-base module; NO rockets) and get back an engineering report showing how it fares under launch, orbital and surface conditions. Credibility matters more than features, so every solver must be validated against known answers before it is shown to a user.

## Rules
- Work in phases. Finish each phase, run its acceptance tests, commit, and write a short summary to PROGRESS.md before starting the next. Don't ask me questions; decide, and record decisions and assumptions in DECISIONS.md.
- Use mature open-source solvers, don't write your own FE solver: Gmsh (meshing), CalculiX (structural static/modal/thermal), and numpy/scipy for simple models. Python 3.11, FastAPI, a job queue (RQ or Celery with Redis), Docker for the solver worker, pytest.
- No made-up numbers. Material properties live in materials.yaml, each with a source and units. Every report must list its assumptions and its limits in plain words ("quasi-static, linear elastic, no joints modelled").
- No security-themed features or tooling. Keep auth to a simple API key for now.
- Keep it runnable on one cheap cloud VM; design the worker so it can later run on cloud batch (AWS Batch / GCP Batch) without changes to the API.

## Phase 0: Scaffold
Repo layout: api/, worker/, solvers/, materials/, reports/, tests/, benchmarks/. A Makefile with `make test`, `make run`, and a Dockerfile for the worker with Gmsh and CalculiX installed. Health-check endpoint and one sample job end to end.

## Phase 1: Structural vertical slice (the thing that must work first)
Input: a STEP or STL file, a material choice per part (or one material), and a launch-load case.
Pipeline:
1. Validate and repair the geometry (watertight check, units, scale sanity check, report problems clearly).
2. Mesh with Gmsh (tetrahedral, with refinement near small features, and report mesh quality).
3. Run in CalculiX:
   a. Modal analysis, with the first 6 natural frequencies compared with a launch-vehicle minimum frequency requirement the user can set (default 100 Hz lateral/axial for small sats; make it configurable).
   b. Quasi-static launch loads, user-set g in each axis (default 10 g), with a fixed-base boundary condition at a chosen face or a set of bolt-hole nodes.
4. Compute von Mises stress, displacement, and the margin of safety per part: MS = (allowable / (stress x safety factor)) - 1. Default safety factor 1.25 for yield; configurable.
5. Report: a PDF and a JSON file with pass/fail, the worst margins, a stress-contour image (render with PyVista off-screen), the first mode shapes, the mesh details, and the assumptions/limits list.

## Phase 1 acceptance tests (must pass before moving on)
- Cantilever beam: FE tip deflection and first natural frequency within 2% of the analytic Euler-Bernoulli answer.
- Plate with a hole under tension: peak stress within 5% of the analytic stress concentration factor (about 3).
- Mesh convergence test: refining the mesh changes the peak stress by less than 5%, or the report flags it as "not converged".
- A deliberately weak design (thin aluminium bracket under 20 g) must be reported as FAIL with a negative margin, and a stiff one as PASS.

## Phase 2: Orbit environment and thermal
- Orbit environment from TLE or user orbital elements (use sgp4 / skyfield): eclipse fraction, solar flux, Earth IR and albedo over time.
- A lumped-parameter thermal model, one node per part (user-grouped), with absorptivity/emissivity from materials.yaml, solving the temperature over several orbits.
- Output the min/max temperature per node against the user's allowable range, plus the thermal-cycling stress estimate from the CTE mismatch.
- Acceptance: a sphere with known properties matches the analytic equilibrium temperature within 3%.

## Phase 3: Surface vehicles
- Rover or drone on the Moon, Mars or Earth: gravity, wheel-ground load cases, drop test (equivalent static load), and a tip-over check for a given slope. Reuse the Phase 1 pipeline.

## Phase 4: Product wrapper
- Upload page (simple HTML), job status, a shareable report link.
- Pricing hooks: a job-cost estimate from the mesh size and solve time, and per-job logs.
- A "compare two designs" report (revision A vs B) as the main feature.

## Phase 5: Confidence page
- A public /validation page listing every benchmark, its analytic value, our result, and the error. This is the trust feature. It auto-rebuilds from the test results.

## Style
Small modules, type hints, docstrings that state the physics and units, no unit-less numbers (use pint or explicit suffixes in names). If a solver step fails, return a clear error to the user rather than a wrong answer.

Start with Phase 0 and Phase 1 now. At the end, give me: what passed, what failed, the solve time for the test CubeSat, and what you would do next.

---

## Addition: report explainer chatbot
A chatbot answers questions about one stress-test report (the JSON from Phase 1 step 5).

- It reads the report only. It never runs or alters an analysis.
- It rejects a report whose margins or pass/fail result contradict its own numbers.
- The default answers are built by code, with no language model.
- A language model is optional and off by default. Its answer is discarded if it contains a number that is not in the report facts.
- Phase 1 must emit JSON matching `reports/schema.py`.
