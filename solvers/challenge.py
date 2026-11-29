"""Challenge 1: runs a user's code and checks the beam it defines.

Runs inside the user's own browser (Pyodide). `run` executes arbitrary code, so it must never
be exposed on a server.
"""

import contextlib
import io
import json
import traceback
from dataclasses import asdict

from solvers.beam import Beam, OutOfRange, materials

LENGTH_mm = 200.0
TIP_FORCE_N = 50.0
SAFETY_FACTOR = 1.25
MIN_FREQUENCY_Hz = 100.0
BONUS_MASS_g = 25.0
MAX_OUTPUT_CHARS = 4000


class CappedOutput(io.StringIO):
    def write(self, text: str) -> int:
        room = MAX_OUTPUT_CHARS - self.tell()
        if room > 0:
            super().write(text[:room])
        return len(text)


def evaluate(beam: Beam) -> dict:
    """Check one beam against the challenge. Raises OutOfRange."""
    fixed = {"length_mm": LENGTH_mm, "tip_force_N": TIP_FORCE_N, "safety_factor": SAFETY_FACTOR}
    for name, required in fixed.items():
        if getattr(beam, name) != required:
            raise OutOfRange(f"this challenge fixes {name} at {required:g}")
    result = beam.analyse()
    checks = [
        {
            "label": "Margin of safety is 0 or higher",
            "value": f"{result.margin_of_safety:.2f}",
            "passed": result.margin_of_safety >= 0,
        },
        {
            "label": f"First natural frequency is at least {MIN_FREQUENCY_Hz:g} Hz",
            "value": f"{result.first_frequency_Hz:.1f} Hz",
            "passed": result.first_frequency_Hz >= MIN_FREQUENCY_Hz,
        },
    ]
    passed = all(check["passed"] for check in checks)
    material = materials()[beam.material]
    return {
        "beam": asdict(beam),
        "results": asdict(result),
        "checks": checks,
        "passed": passed,
        "bonus": passed and result.mass_g <= BONUS_MASS_g,
        "material": asdict(material),
    }


def run(code: str) -> str:
    """Execute the code and return JSON: {"ok", "output", "report" | "error"}."""
    output = CappedOutput()
    namespace: dict = {"__name__": "__challenge__"}
    try:
        with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output):
            exec(compile(code, "your_code.py", "exec"), namespace)
        beam = namespace.get("beam")
        if not isinstance(beam, Beam):
            raise OutOfRange("define a variable named 'beam', for example: beam = Beam(...)")
        payload = {"ok": True, "report": evaluate(beam)}
    except OutOfRange as error:
        payload = {"ok": False, "error": str(error)}
    except BaseException as error:  # includes SystemExit raised by user code
        line = next(
            (f.lineno for f in reversed(traceback.extract_tb(error.__traceback__)) if f.filename == "your_code.py"),
            getattr(error, "lineno", None),
        )
        where = f" on line {line}" if line else ""
        payload = {"ok": False, "error": f"{type(error).__name__}{where}: {error}"}
    payload["output"] = output.getvalue()
    return json.dumps(payload, allow_nan=False)
