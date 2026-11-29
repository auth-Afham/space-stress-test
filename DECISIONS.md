# Decisions and assumptions

## 2026-11-29
- Separate private repo, not part of the AI-Afham chatbot.
- The explainer was built before the solvers, which fixes the report format Phase 1 must produce.
- Code-built answers are the default. The model is opt-in because it sends report data to a third party.
- A report is rejected if its margins differ from `allowable / (stress x safety factor) - 1` by more than 0.005, or its result contradicts its margins or lowest frequency.
- A non-converged mesh does not change PASS/FAIL. Every answer carries a warning.
- The lowest frequency is compared with a single requirement. Separate lateral and axial requirements are not yet represented.
- One load case per report.
- The example report contains invented values, marked `is_example`, with a placeholder material.

## 2026-11-29: first web release
- Plain HTML, CSS and JavaScript with no build step. FastAPI serves `web/`.
- User code runs only in the visitor's browser (Pyodide in a worker, stopped after 10 seconds). `solvers/challenge.py` executes arbitrary code and must never run on a server. Pass/fail is therefore not tamper-proof.
- The challenge is analytic Euler-Bernoulli theory, not finite element analysis. It refuses beams with length under 10 times the largest side, or tip deflection over 10% of length.
- Material values are ASM typical values marked "not for design", read from copies hosted by metal suppliers. Specification minimums are needed before any real design use.
- Layout: code fills the left side, 3D view and quick controls top right, results and docs bottom right. Narrow screens use tabs.
- Python and 3D libraries load from jsDelivr at pinned versions.
- UI text is written directly in the pages, so a language switcher will need it extracted first.

## 2026-11-29: second web release
- Layout rule: one panel (1x1) or two equal halves, with switchers. No other split. This replaces the first release's three-panel layout.
- Challenge page: Code and Sliders switch on the left; 3D view, Results, Docs and Helper on the right. Screens 860 px wide or narrower always show one panel.
- Content pages are a single column. The challenge list is one card per row.
- Large screens scale text automatically. TV mode (button, or `?tv=1`) enlarges it further.
- Challenges are defined in `challenges/challenges.json`, read by both Python and the pages.
- Beam challenges add a design rule, height at most 3 times width, because sideways buckling is not modelled.
- Rover challenge: static rigid-body tip-over only. Its inputs are puzzle values, not data about a real rover.
- The helper is rule-based, not a language model.
- Status page: real reachability checks, plus a cloud HPC panel labelled as simulated.
- Pricing: an estimator using the visitor's own numbers. Starting values are examples. No plan has a price.
