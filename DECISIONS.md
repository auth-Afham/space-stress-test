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
