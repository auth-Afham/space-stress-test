import json
import math

import pytest

from solvers.beam import OutOfRange
from solvers.challenge import challenges, run
from solvers.rover import Rover

# id -> (changes that pass without the bonus or None, changes that earn the bonus)
SOLUTIONS = {
    "mars-lift": ({"rotor_diameter_m": 1.4, "rpm": 2100}, {"rotor_diameter_m": 1.3, "rpm": 2380}),
    "mars-hover": ({"rotor_diameter_m": 1.2, "battery_kg": 0.35}, {"rotor_diameter_m": 1.0, "battery_kg": 0.37}),
    "ruler-bend": ({"height_mm": 4.5}, {"width_mm": 12, "height_mm": 5.5}),
    "park-satellite": ({"altitude_km": 35750}, {"altitude_km": 35800}),
    "solar-power": ({"area_m2": 0.12}, {"area_m2": 0.09}),
    "sharper-than-hubble": ({"mirror_m": 5.0}, {"mirror_m": 3.2}),
    "webb-infrared": ({"mirror_m": 6.0}, {"mirror_m": 5.1}),
    "voyager-call": ({"dish_m": 3.5, "power_W": 20}, {"dish_m": 4.0, "power_W": 15}),
    "bracket-stiffness": ({"height_mm": 5}, {"width_mm": 5, "height_mm": 8}),
    "bracket-strength": (
        {"width_mm": 10, "height_mm": 8},
        {"material": "aluminium_7075_t6", "width_mm": 3.5, "height_mm": 9.5},
    ),
    "bracket-lightweight": ({"width_mm": 7, "height_mm": 7}, {"width_mm": 6.9, "height_mm": 6.9}),
    "rover-slope": (
        {"track_width_mm": 750, "ground_clearance_mm": 200},
        {"track_width_mm": 700, "ground_clearance_mm": 200},
    ),
}


def solve(challenge_id: str, changes: dict) -> dict:
    challenge = challenges()[challenge_id]
    model = challenge["model"]
    arguments = ", ".join(f"{k}={v!r}" for k, v in {**challenge["starter"], **changes}.items())
    source = f"from solvers.{challenge['module']} import {model}\n{challenge['kind']} = {model}({arguments})\n"
    reply = json.loads(run(source, challenge_id))
    assert reply["ok"], reply
    return reply["report"]


def test_every_challenge_has_a_tested_solution() -> None:
    assert set(SOLUTIONS) == set(challenges())


@pytest.mark.parametrize("challenge_id", sorted(SOLUTIONS))
def test_starter_fails(challenge_id: str) -> None:
    assert not solve(challenge_id, {})["passed"]


@pytest.mark.parametrize("challenge_id", sorted(SOLUTIONS))
def test_challenge_is_solvable(challenge_id: str) -> None:
    plain, bonus = SOLUTIONS[challenge_id]
    first = solve(challenge_id, plain)
    assert first["passed"] and not first["bonus"]
    second = solve(challenge_id, bonus)
    assert second["passed"] and second["bonus"]


@pytest.mark.parametrize("challenge_id", sorted(SOLUTIONS))
def test_sliders_can_reach_starter_and_solutions(challenge_id: str) -> None:
    challenge = challenges()[challenge_id]
    for control in challenge["controls"]:
        name = control["param"]
        for values in (challenge["starter"], *SOLUTIONS[challenge_id]):
            if name not in values:
                continue
            steps = (values[name] - control["min"]) / control["step"]
            assert control["min"] <= values[name] <= control["max"], (name, values[name])
            assert steps == pytest.approx(round(steps)), (name, values[name])


@pytest.mark.parametrize("challenge_id", sorted(SOLUTIONS))
def test_fixed_values_match_starter(challenge_id: str) -> None:
    challenge = challenges()[challenge_id]
    # A fixed value may be left out of the starter code if it is the model's default.
    assert all(challenge["starter"].get(name, value) == value for name, value in challenge["fixed"].items())


def test_aspect_rule_blocks_very_thin_beams() -> None:
    report = solve("bracket-strength", {"material": "aluminium_7075_t6", "width_mm": 2, "height_mm": 10})
    failed = [c["label"] for c in report["checks"] if not c["passed"]]
    assert any("design rule" in label for label in failed)


def test_rover_hand_calculation() -> None:
    result = Rover(track_width_mm=800, ground_clearance_mm=200, cg_above_floor_mm=200, slope_deg=30).analyse()
    assert result.cg_height_mm == 400
    assert result.tip_angle_deg == pytest.approx(45)  # atan(400 / 400)
    assert result.margin_of_safety == pytest.approx(1 / (1.5 * math.tan(math.radians(30))) - 1)


@pytest.mark.parametrize("changes", [{"slope_deg": 90}, {"track_width_mm": 0}, {"safety_factor": 0.9}])
def test_rover_refuses_invalid_inputs(changes: dict) -> None:
    values = {"track_width_mm": 500, "ground_clearance_mm": 200, "cg_above_floor_mm": 200, "slope_deg": 30}
    with pytest.raises(OutOfRange):
        Rover(**{**values, **changes}).analyse()


def test_wrong_variable_and_unknown_challenge() -> None:
    assert "named 'rover'" in json.loads(run("beam = 1", "rover-slope"))["error"]
    assert "unknown challenge" in json.loads(run("x = 1", "nope"))["error"]
