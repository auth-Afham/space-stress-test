"""Space models against known values."""

import math

import pytest

from solvers.beam import OutOfRange
from solvers.challenge import challenges, meets
from solvers.space import SIDEREAL_DAY_min, Orbit, RadioLink, SolarArray, Telescope


def test_geostationary_altitude_gives_one_sidereal_day() -> None:
    assert Orbit(altitude_km=35786).analyse().period_min == pytest.approx(SIDEREAL_DAY_min, abs=0.05)


def test_low_orbit_matches_known_values() -> None:
    result = Orbit(altitude_km=400).analyse()
    assert result.period_min == pytest.approx(92.4, abs=0.3)
    assert result.speed_km_per_s == pytest.approx(7.67, abs=0.01)


def test_solar_power_hand_calculation() -> None:
    result = SolarArray(area_m2=0.1, load_W=20, efficiency=0.3, sunlight_fraction=0.5).analyse()
    assert result.average_power_W == pytest.approx(1361 * 0.1 * 0.3 * 0.5)


def test_hubble_diffraction_limit() -> None:
    result = Telescope(mirror_m=2.4, wavelength_nm=500).analyse()
    assert result.resolution_arcsec == pytest.approx(1.22 * 500e-9 / 2.4 * 206264.806, rel=1e-6)
    assert result.light_vs_hubble == 1


def link(**changes: float) -> RadioLink:
    values = dict(challenges()["voyager-call"]["starter"])
    return RadioLink(**{**values, **changes})


def test_link_scales_as_physics_says() -> None:
    base = link().analyse()
    assert link(power_W=46).analyse().data_rate_bit_per_s == pytest.approx(2 * base.data_rate_bit_per_s)
    assert link(dish_m=4).analyse().data_rate_bit_per_s == pytest.approx(4 * base.data_rate_bit_per_s)
    assert link(distance_au=346).analyse().data_rate_bit_per_s == pytest.approx(base.data_rate_bit_per_s / 4)
    # 173 AU is about one light-day
    assert base.one_way_hours == pytest.approx(24, abs=0.1)


@pytest.mark.parametrize(
    "design",
    [
        Orbit(altitude_km=100),
        Orbit(altitude_km=-1),
        SolarArray(area_m2=1, load_W=1, efficiency=1.2, sunlight_fraction=0.5),
        Telescope(mirror_m=0, wavelength_nm=500),
        link(dish_efficiency=2),
        link(dish_m=0.01),
        link(power_W=float("inf")),
    ],
)
def test_invalid_inputs_are_refused(design: object) -> None:
    with pytest.raises(OutOfRange):
        design.analyse()


@pytest.mark.parametrize(
    ("value", "rule", "expected"),
    [(5, {"min": 5}, True), (4.9, {"min": 5}, False), (5, {"max": 5}, True), (5.1, {"max": 5}, False),
     (11, {"target": 10, "tolerance": 1}, True), (8.9, {"target": 10, "tolerance": 1}, False),
     (math.nan, {"min": 0}, False)],
)
def test_rules(value: float, rule: dict, expected: bool) -> None:
    assert meets(value, rule) is expected


def test_every_challenge_has_simple_words_and_a_bonus_in_its_goal() -> None:
    for item in challenges().values():
        assert len(item["simple"]) > 40 and "Bonus: " in item["goal"], item["id"]
    assert sum(item["level"] == "Beginner" for item in challenges().values()) >= 4
