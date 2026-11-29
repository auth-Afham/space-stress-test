"""Optional language-model answers, checked against the report facts.

The check only rejects numbers that are absent from the facts. It cannot tell whether a number
is attached to the right quantity, or catch numbers written as words or wrong wording.
"""

import json
import os
import re
import urllib.request
from collections.abc import Callable

from reports.explainer import explain, facts, verdict, with_warnings
from reports.schema import Report

DEFAULT_MODEL = "gemini-3.5-flash-lite"
TIMEOUT_S = 30
NUMBER = re.compile(r"-?\d+(?:\.\d+)?")

INSTRUCTIONS = (
    "You explain one structural stress-test report. Use only the FACTS below. Do not calculate, "
    "estimate or add any number. Do not give design sign-off. If the facts do not answer the "
    "question, say so. Reply in short plain text.\nFACTS:\n"
)

Generate = Callable[[str, str], str]  # (system instructions, question) -> answer


def numbers_in(text: str) -> set[float]:
    return {float(match) for match in NUMBER.findall(text.replace(",", " "))}


def gemini(system: str, question: str) -> str:
    key = os.environ["GEMINI_API_KEY"]
    model = os.environ.get("GEMINI_MODEL", DEFAULT_MODEL)
    request = urllib.request.Request(
        f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
        data=json.dumps(
            {
                "systemInstruction": {"parts": [{"text": system}]},
                "contents": [{"role": "user", "parts": [{"text": question}]}],
            }
        ).encode(),
        headers={"Content-Type": "application/json", "x-goog-api-key": key},
    )
    with urllib.request.urlopen(request, timeout=TIMEOUT_S) as response:
        data = json.load(response)
    parts = data["candidates"][0]["content"]["parts"]
    return "".join(p.get("text", "") for p in parts if not p.get("thought")).strip()


def explain_with_llm(report: Report, question: str, generate: Generate = gemini) -> str:
    """Model answer preceded by the code-built verdict; falls back to the code-built answer."""
    known = facts(report)
    try:
        answer = generate(INSTRUCTIONS + known, question)
    except (OSError, KeyError, IndexError, ValueError):
        return "(Model unavailable. Answer built from the report.)\n" + explain(report, question)
    if not answer or not numbers_in(answer) <= numbers_in(known):
        return "(Model answer rejected by the number check.)\n" + explain(report, question)
    return with_warnings(report, [verdict(report), "Model explanation:", answer])
