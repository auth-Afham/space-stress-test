"""HTTP API (health check, report explainer) and the website."""

import mimetypes
import os
import secrets
import time
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from api.admin import log_request, router as admin_router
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
    "solvers/drones.py",
    "materials/materials.yaml",
    "challenges/challenges.json",
}
# Some Windows installs map .js to text/plain, which browsers refuse to run as a module.
mimetypes.add_type("text/javascript", ".js")

# The public deployment (PRODUCTION=1) is API-only: the website is served by Cloudflare Pages, and the
# interactive API docs would list every endpoint, so both are switched off.
FRONTEND_URL = "https://space-stress-test.pages.dev"
PRODUCTION = bool(os.environ.get("PRODUCTION"))
app = FastAPI(
    title="space-stress-test",
    docs_url=None if PRODUCTION else "/docs",
    redoc_url=None if PRODUCTION else "/redoc",
    openapi_url=None if PRODUCTION else "/openapi.json",
)
app.include_router(admin_router)
LOGGED_PREFIXES = ("/api/", "/health", "/reports/")


@app.middleware("http")
async def record_requests(request: Request, call_next):
    """Log API calls and failed requests (never addresses, query strings or bodies)."""
    started = time.perf_counter()
    response = await call_next(request)
    path = request.url.path
    if path.startswith(LOGGED_PREFIXES) or response.status_code >= 400:
        log_request(request.method, path, response.status_code, (time.perf_counter() - started) * 1000)
    return response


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


if PRODUCTION:
    @app.get("/", include_in_schema=False)
    def root() -> dict[str, str]:
        return {"service": "space-stress-test API", "website": FRONTEND_URL}
else:
    # Keep last: it answers every path not matched above.
    app.mount("/", StaticFiles(directory=ROOT / "web", html=True), name="web")
