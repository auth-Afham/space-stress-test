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
