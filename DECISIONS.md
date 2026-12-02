# Decisions and assumptions

## 2026-11-29
- Separate repo, not part of the AI-Afham chatbot. Made public as a portfolio project on 2026-12-02.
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

## 2026-11-29: third web release
- Header and footer are one component with the same links, grouped into dropdowns.
- TV layout is detected from the browser name, or no pointer on a screen at least 960 px wide. There is no standard TV signal, so `?tv=1` and `?tv=0` override it for the current tab. This replaces the TV mode button.
- A computer connected to a TV cannot be detected; it gets the large-screen text scaling.
- Profile is device-only with no account, so no personal data is collected by it.
- Plan prices are invented, labelled illustrative, and nothing can be bought.
- Privacy notice and terms are unreviewed drafts, in English only, and claim no PDPA compliance.
- Not built: accounts, bot management, language switcher, reviews (none exist) and careers (no vacancies).

## 2026-11-29: fourth web release
- Header and footer list the same links and notice but look different: dropdown bar above, dark site map below.
- The challenge workspace fills the first screen; the footer is below it.
- All four plans show side by side in one panel at 1000 px or wider, otherwise in one column.
- Every refusal or load failure is explained under the panels, and over the 3D view when there is no shape. The small-deflection message states the smallest usable height.
- Photos are from NASA's image library with credits. Drawings are original SVG files.
- Malay covers the menu, home page and privacy notice. Other pages say they are untranslated.
- Design comparison keeps one pinned design in memory for the current page only.
- The code reading tracker counts only first reads towards coverage, flags overlaps, and flags more than 500 lines an hour.
- If Python has not loaded after 15 seconds the status says it is slow; after 60 seconds a message offers Retry.

## 2026-11-29: fifth web release
- Accounts are demonstrations stored in the browser, with passwords hashed (PBKDF2). This is not authentication: no server checks anything. It departs from the brief's API-key-only rule only on the website.
- Checkout is simulated. It collects no card, bank login or other payment secret, uses invented bank names, and draws a picture that is not a readable QR code.
- Maker and Studio use self-serve checkout; Classroom uses an enquiry form; nothing is sent.
- Progress and the learning matrix belong to the browser, not to a demo account.
- Beam and rover rules stay in code; newer challenge kinds list their rules in the challenge file.
- Orbit, solar, telescope and radio models are first-order formulas. Load, efficiency, noise and transmitter power values are puzzle values.
- The header collapses to a menu button when its contents don't fit, whatever the language.
- Malay and Japanese cover menus, home page and sign-in (privacy notice in Malay only). Other pages stay English without a banner.
- The learning matrix lists ideas by field. It is a learning aid, unrelated to security frameworks.

## 2026-11-29: sixth web release
- Admin is protected by one key (`ADMIN_KEY`), matching the brief's simple API key rule, with a short lock after five wrong keys. It logs requests for review, which goes beyond the brief's "no security features" rule at the owner's request.
- The ledger is append-only, hash-chained and idempotent. It gives tamper evidence, not non-repudiation. Leads and service states are rebuilt from it.
- Contact details are refused in admin fields. Website enquiries are not sent to the server.
- Request logs hold no IP addresses, query strings, keys or bodies.
- Checks the starter design already passes are labelled Keep; the others Goal.
- Drone models use approximate Mars air values and puzzle values for thrust coefficient, figure of merit, masses and battery energy.
- Sound is generated in the browser and off by default. Particles, confetti and motion respect settings and reduced-motion.
- Statistics count only runs the visitor starts.
- News covers this project only; no outside feeds.

## 2026-11-29: seventh web release
- The footer no longer repeats sign-in. It holds the page links, copyright, demonstration notice, non-affiliation notice and credits. This replaces the earlier rule that header and footer match exactly.
- Visual identity: Chakra Petch, IBM Plex Sans and IBM Plex Mono, hosted with the site; planet colours; bevelled corners where the browser supports them (rounded elsewhere).
- Music is rendered once per track into a loop on a clock saved in the browser. One tab plays, chosen with a browser lock. A short gap on page change remains.
- The welcome note says the project is built with AI assistance and links to the progress page and GitHub.
- The progress page shows only counts exported from the tracker, including zeros. Study levels are self-assessed.
- Community updates are plain text in the append-only ledger. Archiving hides them but does not erase them. Email addresses and phone-length numbers are refused.
- The home page uses one section shape, with switchers where there were stacked alternating rows.
