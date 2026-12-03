import numpy as np
import pytest

from stormwatch import forecast as f


def integrate(v0, wind, gamma, seconds, steps=20000):
    """Plain RK4 of the drag equation, as an independent check on the closed form."""
    r, v, dt = 0.0, v0, seconds / steps

    def a(speed):
        return -gamma * (speed - wind) * abs(speed - wind)

    for _ in range(steps):
        k1v, k1r = a(v), v
        k2v, k2r = a(v + dt / 2 * k1v), v + dt / 2 * k1v
        k3v, k3r = a(v + dt / 2 * k2v), v + dt / 2 * k2v
        k4v, k4r = a(v + dt * k3v), v + dt * k3v
        r += dt / 6 * (k1r + 2 * k2r + 2 * k3r + k4r)
        v += dt / 6 * (k1v + 2 * k2v + 2 * k3v + k4v)
    return r, v


@pytest.mark.parametrize("v0", [1500.0, 800.0, 300.0])
def test_closed_form_matches_numerical_integration(v0):
    seconds = 2 * 86400.0
    r, v = integrate(v0, 400.0, f.GAMMA_PER_KM, seconds)
    assert float(f.travelled(seconds, v0, 400.0, f.GAMMA_PER_KM)) == pytest.approx(r, rel=1e-6)
    assert float(f.speed_at(seconds, v0, 400.0, f.GAMMA_PER_KM)) == pytest.approx(v, rel=1e-6)


def test_transit_time_covers_exactly_the_distance():
    t = f.transit_time(1000.0, 400.0, f.GAMMA_PER_KM)
    assert float(f.travelled(t, 1000.0, 400.0, f.GAMMA_PER_KM)) == pytest.approx(f.DISTANCE_KM, rel=1e-9)


def test_cme_at_wind_speed_moves_uniformly():
    assert float(f.transit_time(400.0, 400.0, f.GAMMA_PER_KM)) == pytest.approx(f.DISTANCE_KM / 400.0)


def test_faster_cme_arrives_sooner_and_drag_slows_it():
    fast, slow = f.transit_time(np.array([1500.0, 700.0]), 400.0, f.GAMMA_PER_KM)
    assert fast < slow
    assert f.transit_time(1500.0, 400.0, 2e-7) > f.transit_time(1500.0, 400.0, 0.2e-7)
    assert 400 < float(f.speed_at(fast, 1500.0, 400.0, f.GAMMA_PER_KM)) < 1500


@pytest.mark.parametrize("bad", [(0, 400, 1e-7), (500, 0, 1e-7), (500, 400, 0)])
def test_nonsense_inputs_are_refused(bad):
    with pytest.raises(ValueError):
        f.transit_time(*bad)


def test_ensemble_is_reproducible_and_brackets_the_single_run():
    hours, _ = f.ensemble(1000.0, members=4000, seed=1)
    again, _ = f.ensemble(1000.0, members=4000, seed=1)
    assert np.array_equal(hours, again) and len(hours) == 4000
    single = float(f.transit_time(1000.0, f.DEFAULT_WIND_KM_S, f.GAMMA_PER_KM)) / 3600
    low, high = np.percentile(hours, [10, 90])
    assert low < single < high


def test_latest_wind_handles_missing_file(tmp_path):
    assert f.latest_wind(tmp_path / "none.json") is None
