import json
import math

import pytest

from solvers.beam import OutOfRange
from solvers.challenge import challenges, passing_at_start, run
from solvers.drones import MARS_AIR_DENSITY_kg_per_m3, MARS_GRAVITY_m_per_s2, Hover, Lift, disc_area_m2


def test_lift_hand_calculation() -> None:
    result = Lift(rotor_diameter_m=1.21, rpm=2600, mass_kg=1.8, thrust_coefficient=0.007).analyse()
    speed = math.pi * 1.21 * 2600 / 60
    assert result.tip_speed_m_per_s == pytest.approx(speed)
    assert result.tip_mach == pytest.approx(speed / 233)
    assert result.thrust_N == pytest.approx(0.007 * 0.017 * (math.pi * 1.21**2 / 2) * speed**2)
    assert result.thrust_to_weight == pytest.approx(result.thrust_N / (1.8 * 3.71))


def hover(**changes: float) -> Hover:
    return Hover(**{**challenges()["mars-hover"]["starter"], **changes})


def test_hover_matches_momentum_theory() -> None:
    result = hover().analyse()
    area = disc_area_m2(0.8)
    weight = result.total_mass_kg * MARS_GRAVITY_m_per_s2
    induced = math.sqrt(weight / (2 * MARS_AIR_DENSITY_kg_per_m3 * area))
    assert result.hover_power_W == pytest.approx(weight * induced / 0.5)


@pytest.mark.parametrize(
    "design",
    [Lift(rotor_diameter_m=1.5, rpm=4000, mass_kg=1.8, thrust_coefficient=0.007),
     Lift(rotor_diameter_m=0, rpm=100, mass_kg=1, thrust_coefficient=0.007),
     hover(usable_fraction=1.5), hover(battery_kg=-1)],
)
def test_invalid_flight_inputs_are_refused(design: object) -> None:
    with pytest.raises(OutOfRange):
        design.analyse()


@pytest.mark.parametrize("challenge_id", sorted(challenges()))
def test_each_check_says_whether_it_passed_at_the_start(challenge_id: str) -> None:
    challenge = challenges()[challenge_id]
    kept = passing_at_start(challenge_id)
    assert not all(kept), "the starter design must leave something to fix"
    arguments = ", ".join(f"{k}={v!r}" for k, v in challenge["starter"].items())
    code = f"from solvers.{challenge['module']} import {challenge['model']}\n{challenge['kind']} = {challenge['model']}({arguments})"
    checks = json.loads(run(code, challenge_id))["report"]["checks"]
    assert [c["keep"] for c in checks] == [c["passed"] for c in checks] == list(kept)
