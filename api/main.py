"""HTTP API (health check, report explainer) and the website."""

import mimetypes
import os
import secrets
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from reports.explainer import explain
from reports.llm import explain_with_llm
from reports.schema import Report

ROOT = Path(__file__).resolve().parent.parent
# The only files outside web/ that the browser may fetch (for the in-browser Python runner).
BROWSER_FILES = {
    "solvers/__init__.py",
    "solvers/beam.py",
    "solvers/challenge.py",
    "solvers/rover.py",
    "solvers/space.py",
    "materials/materials.yaml",
    "challenges/challenges.json",
}
# Some Windows installs map .js to text/plain, which browsers refuse to run as a module.
mimetypes.add_type("text/javascript", ".js")

app = FastAPI(title="space-stress-test")


def require_api_key(x_api_key: Annotated[str, Header()] = "") -> None:
    expected = os.environ.get("API_KEY", "")
    if not expected:
        raise HTTPException(503, "API_KEY is not set on the server")
    if not secrets.compare_digest(x_api_key.encode(), expected.encode()):
        raise HTTPException(401, "invalid API key")


class Question(BaseModel):
    report: Report
    question: Annotated[str, Field(min_length=1, max_length=500)]
    use_llm: bool = False


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/reports/explain", dependencies=[Depends(require_api_key)])
def explain_report(body: Question) -> dict[str, str]:
    answer = explain_with_llm if body.use_llm else explain
    return {"answer": answer(body.report, body.question)}


@app.get("/py/{path:path}", include_in_schema=False)
def browser_file(path: str) -> FileResponse:
    if path not in BROWSER_FILES:
        raise HTTPException(404)
    return FileResponse(ROOT / path, media_type="text/plain")


# Keep last: it answers every path not matched above.
app.mount("/", StaticFiles(directory=ROOT / "web", html=True), name="web")
