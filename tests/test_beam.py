import json
import math

import pytest
import yaml

from solvers.beam import FIRST_MODE_ROOT, MATERIALS_PATH, Beam, OutOfRange, materials
from solvers.challenge import MAX_OUTPUT_CHARS, run

STARTER = {"material": "aluminium_6061_t6", "length_mm": 200, "width_mm": 20, "height_mm": 4, "tip_force_N": 50}


def beam(**changes: object) -> Beam:
    return Beam(**{**STARTER, **changes})


def code(**changes: object) -> str:
    arguments = ", ".join(f"{k}={v!r}" for k, v in {**STARTER, **changes}.items())
    return f"from solvers.beam import Beam\nbeam = Beam({arguments})\n"


def test_hand_calculation() -> None:
    # b=20, h=5, L=200 mm, F=50 N, E=68.9 GPa: I = 208.333 mm^4
    result = beam(height_mm=5).analyse()
    assert result.max_stress_MPa == pytest.approx(120.0)  # 6*50*200 / (20*25)
    assert result.tip_deflection_mm == pytest.approx(50 * 200**3 / (3 * 68900 * (20 * 5**3 / 12)))
    assert result.margin_of_safety == pytest.approx(276 / (120 * 1.25) - 1)
    assert result.mass_g == pytest.approx(54.0)  # 20 cm^3 x 2.7 g/cm^3
    # f1 = (k^2 / (2 pi L^2)) * (h / sqrt(12)) * sqrt(E / rho)
    expected = FIRST_MODE_ROOT**2 / (2 * math.pi * 0.2**2) * 0.005 / math.sqrt(12) * math.sqrt(68.9e9 / 2700)
    assert result.first_frequency_Hz == pytest.approx(expected)


def test_first_mode_root_satisfies_frequency_equation() -> None:
    assert 1 + math.cos(FIRST_MODE_ROOT) * math.cosh(FIRST_MODE_ROOT) == pytest.approx(0, abs=1e-7)


def test_frequency_follows_weaker_plane() -> None:
    tall = beam(width_mm=5, height_mm=10).analyse()
    flat = beam(width_mm=10, height_mm=5).analyse()
    assert tall.first_frequency_Hz == pytest.approx(flat.first_frequency_Hz)
    assert (tall.first_mode_plane, flat.first_mode_plane) == ("width", "height")


@pytest.mark.parametrize(
    "changes",
    [
        {"height_mm": 0},
        {"height_mm": -5},
        {"width_mm": float("nan")},
        {"width_mm": "20"},
        {"width_mm": 25},  # too stubby
        {"height_mm": 3},  # large deflection
        {"safety_factor": 0.5},
        {"material": "unobtainium"},
    ],
)
def test_out_of_range_inputs_are_refused(changes: dict) -> None:
    with pytest.raises(OutOfRange):
        beam(**changes).analyse()


def test_every_material_has_a_source() -> None:
    raw = yaml.safe_load(MATERIALS_PATH.read_text(encoding="utf-8"))
    for key, entry in raw.items():
        assert entry["source"] and entry["source_url"].startswith("https://") and entry["basis"], key
    assert set(raw) == set(materials())


@pytest.mark.parametrize(
    ("changes", "passed", "bonus"),
    [
        ({}, False, False),  # starter: strong enough, frequency too low
        ({"height_mm": 5}, True, False),
        ({"width_mm": 5, "height_mm": 8}, True, True),
    ],
)
def test_challenge_outcomes(changes: dict, passed: bool, bonus: bool) -> None:
    report = json.loads(run(code(**changes)))["report"]
    assert (report["passed"], report["bonus"]) == (passed, bonus)


def test_challenge_locks_load_and_length() -> None:
    for changes in ({"tip_force_N": 1}, {"length_mm": 150}, {"safety_factor": 1.0}):
        reply = json.loads(run(code(**changes)))
        assert not reply["ok"] and "fixes" in reply["error"]


@pytest.mark.parametrize(
    ("source", "message"),
    [
        ("x = 1", "define a variable named 'beam'"),
        ("a = 1\nb = a / 0", "ZeroDivisionError on line 2"),
        ("def (:", "SyntaxError on line 1"),
        ("raise SystemExit(0)", "SystemExit"),
    ],
)
def test_user_errors_are_reported(source: str, message: str) -> None:
    reply = json.loads(run(source))
    assert not reply["ok"] and message in reply["error"]


def test_output_is_captured_and_capped() -> None:
    reply = json.loads(run("for i in range(10000): print('hello')\n" + code()))
    assert reply["ok"] and len(reply["output"]) == MAX_OUTPUT_CHARS
