.PHONY: test run

test:
	uv run pytest

run:
	uv run uvicorn api.main:app --reload
