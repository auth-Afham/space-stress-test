import json
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from api.main import app
from reports.cli import main
from reports.explainer import EXAMPLE_BANNER, NOT_CONVERGED, explain
from reports.llm import explain_with_llm
from reports.schema import Report

EXAMPLE = Path(__file__).parents[1] / "reports" / "examples" / "example_report.json"


@pytest.fixture
def data() -> dict[str, Any]:
    return json.loads(EXAMPLE.read_text(encoding="utf-8"))


@pytest.fixture
def report(data: dict[str, Any]) -> Report:
    return Report.model_validate(data)


def test_failure_names_both_causes(report: Report) -> None:
    answer = explain(report, "Why did it fail?")
    assert "'arm' has a negative margin (-0.33)" in answer
    assert "85 Hz) is below the required 100 Hz" in answer


def test_every_answer_carries_warnings(report: Report) -> None:
    for question in ["why", "mesh", "something unrelated"]:
        answer = explain(report, question)
        assert EXAMPLE_BANNER in answer
        assert NOT_CONVERGED in answer


def test_required_stress_follows_margin_formula(report: Report) -> None:
    # 200 MPa allowable / 1.25 safety factor = 160 MPa
    assert "at or below 160 MPa" in explain(report, "margins")


def test_unknown_question_is_declined(report: Report) -> None:
    assert "can't answer that" in explain(report, "What colour is it?")


def test_passing_report(data: dict[str, Any]) -> None:
    data["parts"] = data["parts"][:1]
    data["modal"]["natural_frequencies_Hz"] = [120]
    data["mesh"]["converged"] = True
    data["result"] = "PASS"
    answer = explain(Report.model_validate(data), "result")
    assert "PASS" in answer
    assert NOT_CONVERGED not in answer


@pytest.mark.parametrize(
    "change",
    [
        lambda d: d.update(result="PASS"),
        lambda d: d["parts"][1].update(margin_of_safety=0.2),
        lambda d: d["parts"][0].update(max_von_mises_MPa=float("nan")),
        lambda d: d["parts"][0].update(allowable_MPa=0),
        lambda d: d.update(parts=[]),
        lambda d: d.update(assumptions=[]),
        lambda d: d.update(unexpected="field"),
    ],
)
def test_inconsistent_or_malformed_reports_are_rejected(data: dict[str, Any], change: Any) -> None:
    change(data)
    with pytest.raises(ValidationError):
        Report.model_validate(data)


def test_llm_answer_with_known_numbers_is_kept(report: Report) -> None:
    answer = explain_with_llm(report, "why", lambda s, q: "The arm carries 240 MPa.")
    assert "Model explanation:" in answer
    assert "FAIL" in answer
    assert EXAMPLE_BANNER in answer


@pytest.mark.parametrize("invented", ["Use a 3 mm wall.", "The margin is 0.33.", ""])
def test_llm_answer_with_new_numbers_is_rejected(report: Report, invented: str) -> None:
    answer = explain_with_llm(report, "why", lambda s, q: invented)
    assert "rejected by the number check" in answer


def test_llm_failure_falls_back(report: Report) -> None:
    def offline(system: str, question: str) -> str:
        raise OSError("offline")

    assert "Model unavailable" in explain_with_llm(report, "why", offline)


def test_api(data: dict[str, Any], monkeypatch: pytest.MonkeyPatch) -> None:
    client = TestClient(app)
    body = {"report": data, "question": "why did it fail"}
    assert client.get("/health").json() == {"status": "ok"}

    monkeypatch.delenv("API_KEY", raising=False)
    assert client.post("/reports/explain", json=body).status_code == 503

    monkeypatch.setenv("API_KEY", "test-key")
    headers = {"X-API-Key": "test-key"}
    assert client.post("/reports/explain", json=body).status_code == 401
    ok = client.post("/reports/explain", json=body, headers=headers)
    assert ok.status_code == 200
    assert "FAIL" in ok.json()["answer"]
    data["result"] = "PASS"
    assert client.post("/reports/explain", json=body, headers=headers).status_code == 422


def test_cli(capsys: pytest.CaptureFixture[str], tmp_path: Path) -> None:
    assert main([str(EXAMPLE), "why"]) == 0
    assert "FAIL" in capsys.readouterr().out
    assert main([str(tmp_path / "missing.json"), "why"]) == 1
