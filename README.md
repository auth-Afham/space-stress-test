# space-stress-test

Private. A planned stress-testing service for space hardware designs (no rockets). See [SPEC.md](SPEC.md).

**Status:** only the report explainer works. There is no meshing or solver yet, so this cannot analyse a design.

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
