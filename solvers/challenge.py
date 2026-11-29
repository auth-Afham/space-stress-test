"""Runs a user's code and checks the design it defines against a challenge.

Challenges are defined in challenges/challenges.json. This runs inside the user's own browser
(Pyodide). `run` executes arbitrary code, so it must never be exposed on a server.
"""

import contextlib
import io
import json
import traceback
from dataclasses import asdict
from functools import lru_cache
from pathlib import Path

from solvers.beam import Beam, OutOfRange, materials
from solvers.drones import Hover, Lift
from solvers.rover import Rover
from solvers.space import Orbit, RadioLink, SolarArray, Telescope

CHALLENGES_PATH = Path(__file__).resolve().parent.parent / "challenges" / "challenges.json"
DEFAULT_CHALLENGE = "bracket-stiffness"
MODELS = {
    "beam": Beam,
    "rover": Rover,
    "orbit": Orbit,
    "power": SolarArray,
    "telescope": Telescope,
    "link": RadioLink,
    "lift": Lift,
    "hover": Hover,
}
MAX_OUTPUT_CHARS = 4000


@lru_cache(maxsize=1)
def challenges() -> dict[str, dict]:
    return {item["id"]: item for item in json.loads(CHALLENGES_PATH.read_text(encoding="utf-8"))}


class CappedOutput(io.StringIO):
    def write(self, text: str) -> int:
        room = MAX_OUTPUT_CHARS - self.tell()
        if room > 0:
            super().write(text[:room])
        return len(text)


def check(label: str, value: str, passed: bool, hint: str) -> dict:
    return {"label": label, "value": value, "passed": passed, "hint": hint}


def evaluate_beam(beam: Beam, rules: dict) -> dict:
    result = beam.analyse()
    material = materials()[beam.material]
    ratio = beam.height_mm / beam.width_mm
    checks = [
        check(
            "Margin of safety is 0 or higher",
            f"{result.margin_of_safety:.2f}",
            result.margin_of_safety >= rules["min_margin"],
            "Bending stress is 6FL / (b h²): height lowers it with its square, width only in proportion. "
            "A stronger alloy raises the allowable stress.",
        )
    ]
    if "min_frequency_Hz" in rules:
        checks.append(
            check(
                f"First natural frequency is at least {rules['min_frequency_Hz']:g} Hz",
                f"{result.first_frequency_Hz:.1f} Hz",
                result.first_frequency_Hz >= rules["min_frequency_Hz"],
                "The first frequency rises with the smaller of width and height. Swapping between these "
                "two alloys barely changes it, because their stiffness per density is nearly equal.",
            )
        )
    if "max_mass_g" in rules:
        checks.append(
            check(
                f"Mass is {rules['max_mass_g']:g} g or less",
                f"{result.mass_g:.1f} g",
                result.mass_g <= rules["max_mass_g"],
                "Mass is density x width x height x length. Decide which dimension is doing the work "
                "and trim the other.",
            )
        )
    if "max_deflection_mm" in rules:
        checks.append(
            check(
                f"The end sags {rules['max_deflection_mm']:g} mm or less",
                f"{result.tip_deflection_mm:.2f} mm",
                result.tip_deflection_mm <= rules["max_deflection_mm"],
                "Sag falls with the cube of the thickness: a little thicker helps a lot.",
            )
        )
    checks.append(
        check(
            f"Height is at most {rules['max_height_to_width']:g} times the width (design rule)",
            f"{ratio:.2f}",
            ratio <= rules["max_height_to_width"],
            "Very tall, thin beams can buckle sideways, which this model does not calculate. "
            "Widen the section or reduce its height.",
        )
    )
    return {
        "results": asdict(result),
        "checks": checks,
        "metrics": [
            ["Peak bending stress", f"{result.max_stress_MPa:.1f} MPa"],
            ["Yield strength", f"{material.yield_strength_MPa:g} MPa"],
            ["Tip deflection", f"{result.tip_deflection_mm:.2f} mm"],
            ["First natural frequency", f"{result.first_frequency_Hz:.1f} Hz"],
            ["Mass of beam", f"{result.mass_g:.1f} g"],
        ],
        "notes": [
            f"{material.name}, {material.basis}. Source: {material.source}.",
            "Analytic beam theory, run in your browser. Not finite element analysis.",
        ],
    }


def evaluate_rover(rover: Rover, rules: dict) -> dict:
    result = rover.analyse()
    checks = [
        check(
            f"Tip-over margin on a {rover.slope_deg:g}° slope is 0 or higher",
            f"{result.margin_of_safety:.2f}",
            result.margin_of_safety >= rules["min_margin"],
            "The tip angle is atan(half the track / CG height). Widen the track or lower the centre of gravity.",
        ),
        check(
            f"Ground clearance is at least {rules['min_clearance_mm']:g} mm",
            f"{rover.ground_clearance_mm:g} mm",
            rover.ground_clearance_mm >= rules["min_clearance_mm"],
            "Raise the clearance. That also raises the centre of gravity, so recheck the track.",
        ),
        check(
            f"Track width is {rules['max_track_mm']:g} mm or less",
            f"{rover.track_width_mm:g} mm",
            rover.track_width_mm <= rules["max_track_mm"],
            "Narrow the track, then lower the clearance as far as allowed to keep the margin.",
        ),
    ]
    return {
        "results": asdict(result),
        "checks": checks,
        "metrics": [
            ["Centre of gravity height", f"{result.cg_height_mm:g} mm"],
            ["Static tip-over angle", f"{result.tip_angle_deg:.1f}°"],
            ["Slope", f"{rover.slope_deg:g}°"],
        ],
        "notes": ["Static, rigid-body, sideways tip-over only. Run in your browser."],
    }


def meets(value: float, rule: dict) -> bool:
    """True if a value satisfies a rule with "min", "max", or "target" and "tolerance"."""
    if "target" in rule:
        return abs(value - rule["target"]) <= rule["tolerance"]
    return rule.get("min", value) <= value <= rule.get("max", value)


def evaluate_listed(design: object, challenge: dict) -> dict:
    """Checks and metrics for challenges whose rules are listed in the challenge file."""
    results = asdict(design.analyse())
    values = {**asdict(design), **results}

    def show(metric: str) -> str:
        spec = next((m for m in challenge["metrics"] if m["metric"] == metric), None)
        if spec is None:
            return f"{values[metric]:g}"
        return f"{values[metric]:,.{spec['digits']}f} {spec['unit']}".strip()

    return {
        "results": results,
        "checks": [
            check(rule["label"], show(rule["metric"]), meets(values[rule["metric"]], rule), rule["hint"])
            for rule in challenge["rules"]
        ],
        "metrics": [[m["label"], show(m["metric"])] for m in challenge["metrics"]],
        "notes": ["First-order formula, run in your browser. " + challenge["docs"]["limits"]],
    }


EVALUATORS = {"beam": evaluate_beam, "rover": evaluate_rover}


def assess(design: object, challenge: dict) -> dict:
    """The checks, results and metrics for one design."""
    kind = challenge["kind"]
    if kind in EVALUATORS:
        return EVALUATORS[kind](design, challenge["rules"])
    return evaluate_listed(design, challenge)


@lru_cache(maxsize=None)
def passing_at_start(challenge_id: str) -> tuple[bool, ...]:
    """Which checks the untouched starter design already meets: the rules to keep while fixing the rest."""
    challenge = challenges()[challenge_id]
    starter = MODELS[challenge["kind"]](**challenge["starter"])
    return tuple(item["passed"] for item in assess(starter, challenge)["checks"])


def evaluate(design: object, challenge_id: str = DEFAULT_CHALLENGE) -> dict:
    """Check one design against a challenge. Raises OutOfRange."""
    challenge = challenges()[challenge_id]
    kind = challenge["kind"]
    for name, required in challenge["fixed"].items():
        if getattr(design, name) != required:
            raise OutOfRange(f"this challenge fixes {name} at {required:g}")
    report = assess(design, challenge)
    for item, kept in zip(report["checks"], passing_at_start(challenge_id)):
        item["keep"] = kept
    passed = all(item["passed"] for item in report["checks"])
    params = asdict(design)
    bonus = challenge["bonus"]
    measured = {**params, **report["results"]}[bonus["metric"]]
    return {
        "kind": kind,
        "params": params,
        "passed": passed,
        "bonus": passed and meets(measured, bonus),
        **report,
    }


def run(code: str, challenge_id: str = DEFAULT_CHALLENGE) -> str:
    """Execute the code and return JSON: {"ok", "output", "report" | "error"}."""
    output = CappedOutput()
    namespace: dict = {"__name__": "__challenge__"}
    try:
        if challenge_id not in challenges():
            raise OutOfRange(f"unknown challenge '{challenge_id}'")
        kind = challenges()[challenge_id]["kind"]
        with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output):
            exec(compile(code, "your_code.py", "exec"), namespace)
        design = namespace.get(kind)
        model = MODELS[kind]
        if not isinstance(design, model):
            raise OutOfRange(f"define a variable named '{kind}', for example: {kind} = {model.__name__}(...)")
        payload = {"ok": True, "report": evaluate(design, challenge_id)}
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
