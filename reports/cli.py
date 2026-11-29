"""Chat about a report in the terminal: python -m reports.cli REPORT.json ["question"] [--llm]"""

import argparse
import sys
from pathlib import Path

from pydantic import ValidationError

from reports.explainer import explain
from reports.llm import explain_with_llm
from reports.schema import Report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Ask questions about a stress-test report.")
    parser.add_argument("report", type=Path)
    parser.add_argument("question", nargs="?")
    parser.add_argument("--llm", action="store_true", help="send report facts to Gemini")
    args = parser.parse_args(argv)

    try:
        report = Report.model_validate_json(args.report.read_text(encoding="utf-8"))
    except (OSError, UnicodeError, ValidationError) as error:
        print(f"Cannot use this report: {error}", file=sys.stderr)
        return 1
    answer = explain_with_llm if args.llm else explain

    if args.question:
        print(answer(report, args.question))
        return 0
    print("Ask about this report. Empty line to quit.")
    while True:
        try:
            question = input("> ").strip()
        except (EOFError, KeyboardInterrupt):
            return 0
        if not question:
            return 0
        print(answer(report, question))


if __name__ == "__main__":
    raise SystemExit(main())
