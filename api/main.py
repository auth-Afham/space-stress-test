"""HTTP API: health check and report explainer."""

import os
import secrets
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from reports.explainer import explain
from reports.llm import explain_with_llm
from reports.schema import Report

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
