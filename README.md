# space-stress-test

Private. A planned stress-testing service for space hardware designs (no rockets). See [SPEC.md](SPEC.md).

**Status:** a website with four in-browser challenges, and the report explainer. There is no meshing or finite element solver yet, so this cannot analyse an uploaded design.

## Website

```powershell
uv run uvicorn api.main:app --reload
```

Open <http://127.0.0.1:8000>. The first load downloads Python into the browser, so it needs an internet connection. No `API_KEY` is needed for the website. Add `?tv=1` to an address for larger text.

To add a challenge, edit `challenges/challenges.json` and add its solutions to `tests/test_challenges.py`.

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
uv run uvicorn api.main:app --reload    # docs at http://127.0.0.1:8000/docs
```

`POST /reports/explain` takes `{"report": {...}, "question": "...", "use_llm": false}` with an `X-API-Key` header.

## Language model (optional)

Set `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`), then use `--llm` or `"use_llm": true`. This sends the report facts and your question to Google, so don't use it on designs you can't share.

The example report holds invented test values. It is not a solver result.
