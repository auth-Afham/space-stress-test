import math
from pathlib import Path

import numpy as np
import pytest

from hpc import quake_montecarlo as q

FEEDS = sorted((Path(__file__).parent.parent / "hpc" / "data" / "raw_feeds").glob("*.geojson"))


def test_saved_feeds_parse_into_records():
    assert FEEDS, "sample USGS feeds are missing"
    generated, records = q.parse_file(FEEDS[0])
    assert generated > 0 and len(records) > 50
    assert all(mag >= 4.4 for _id, _t, mag, *_ in records)


def test_b_value_is_recovered_from_synthetic_catalogue():
    rng = np.random.default_rng(1)
    true_b = 1.0
    # Gutenberg-Richter magnitudes above completeness, binned to 0.1
    raw = q.MC - q.DM / 2 + rng.exponential(1 / (true_b * math.log(10)), 20000)
    mags = np.round(raw, 1)
    b, err, n = q.fit_b_value(mags)
    assert abs(b - true_b) < 0.05 and err < 0.02 and n > 19000


def test_b_value_needs_enough_events():
    with pytest.raises(ValueError):
        q.fit_b_value(np.array([4.6, 4.7, 5.0]))


def test_monte_carlo_is_reproducible_for_a_seed():
    first = q.run_monte_carlo(16.5, 1.0, 20000, 1, 7)
    second = q.run_monte_carlo(16.5, 1.0, 20000, 1, 7)
    assert np.array_equal(first, second)
    assert len(first) == 20000


def test_monte_carlo_mean_matches_theory():
    # With b = 1 the share of M4.5+ quakes that reach M5.0 is 10 ** -(4.95 - 4.45) = 0.316
    expected = 16.5 * 10 ** -0.5
    counts = q.run_monte_carlo(16.5, 1.0, 200000, 1, 3)
    assert counts.mean() == pytest.approx(expected, rel=0.01)


def test_flyby_recovers_the_miss_distance_and_conserves_energy():
    name, miss_au, v_inf = q.DEMO_NEOS[0]
    result = q.flyby((name, miss_au, v_inf, 0.005))
    assert result["des"] == name
    assert result["rel_err_q"] < 1e-4
    assert result["energy_drift"] < 1e-8
    assert 0 < result["deflection_deg"] < 5


def test_slower_object_is_bent_more_by_earth():
    fast = q.flyby(("fast", 0.009, 20.0, 0.005))
    slow = q.flyby(("slow", 0.009, 2.0, 0.005))
    assert slow["deflection_deg"] > fast["deflection_deg"]
