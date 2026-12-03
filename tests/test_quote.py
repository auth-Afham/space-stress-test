"""The mission cover quote simulation: invented pricing, and nothing leaves the browser."""

import json
import re
import subprocess
from pathlib import Path

from test_scripts import NODE

WEB = Path(__file__).parents[1] / "web"
MODEL = (WEB / "assets" / "quote-model.js").resolve()
ANSWERS = {
    "mission": "Test flight", "asset": "cubesat", "value": 200000, "mass": 4, "destination": "leo",
    "months": 12, "history": "yes", "safeguards": [], "covers": ["launch", "operations"],
}


def run_js(expression: str):
    script = f'import * as m from "{MODEL.as_uri()}";\nconsole.log(JSON.stringify({expression}));'
    done = subprocess.run([str(NODE), "--input-type=module", "-e", script], capture_output=True, check=True, text=True)
    return json.loads(done.stdout)


def price(tier: str = "standard", **changes):
    return run_js(f"m.quote({json.dumps({**ANSWERS, **changes})}, '{tier}')")


def test_price_adds_up_and_matches_the_hand_calculation() -> None:
    result = price()
    # factor = LEO 1 x (0.8 + 0.2 x sqrt(1)) x flown before 0.95
    assert [line["amount"] for line in result["lines"]] == [round(200000 * 0.09 * 0.55 * 0.95), round(200000 * 0.09 * 0.45 * 0.95)]
    assert result["premium"] == sum(line["amount"] for line in result["lines"]) + result["fee"]
    assert result["excess"] == 20000 and result["monthly"] * 12 >= result["premium"]


def test_safeguards_lower_the_price_and_risk_raises_it() -> None:
    base = price()["premium"]
    assert price(safeguards=["tested", "redundant"])["premium"] < base
    assert price(destination="mars")["premium"] > base
    assert price("lean")["premium"] < base < price("full")["premium"]


def test_incomplete_or_wild_answers_are_refused_with_a_reason() -> None:
    bad = {**ANSWERS, "mission": " ", "value": 5, "covers": []}
    assert [p["field"] for p in run_js(f"m.problems({json.dumps(bad)})")] == ["mission", "value", "covers"]
    assert run_js("m.problems({})")


def test_reference_depends_only_on_answers_and_time() -> None:
    code = f"[m.reference('QT', {json.dumps(ANSWERS)}, 1796000000000), m.reference('QT', {json.dumps(ANSWERS)}, 1796000000000)]"
    first, second = run_js(code)
    assert first == second and re.fullmatch(r"QT-2026-[0-9A-Z]{7}", first)


def test_nothing_is_sent_and_no_personal_or_payment_details_are_asked() -> None:
    source = (WEB / "assets" / "quote.js").read_text(encoding="utf-8")
    page = (WEB / "quote.html").read_text(encoding="utf-8")
    for word in ("fetch(", "XMLHttpRequest", "sendBeacon", "WebSocket"):
        assert word not in source
    assert not re.search(r'type:? ?=? ?"(email|tel|password)"', source + page)
    assert "Simulation only" in page and "not insurance" in page
