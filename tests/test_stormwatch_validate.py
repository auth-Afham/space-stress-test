from datetime import datetime

import numpy as np
import pytest

from stormwatch import add_wind
from stormwatch import validate as v


def test_event_table_follows_the_stated_rule():
    events = v.load()
    assert len(events) == 32
    assert len({e.cme_id for e in events}) == 32
    assert all(e.cme_id.startswith("2024-") and e.speed_km_s >= 800 and 0 < e.observed_h < 168 for e in events)


def test_error_measures():
    result = v.errors(np.array([12.0, 8.0]), np.array([10.0, 10.0]))
    assert result == {"bias_h": 0.0, "mae_h": 2.0, "rmse_h": 2.0}


def test_validation_runs_and_the_model_beats_constant_speed():
    result = v.validate(v.load(), members=2000)
    assert result["events"] == 32
    assert result["drag_model"]["mae_h"] < result["constant_speed"]["mae_h"]
    assert 0 <= result["inside_80_percent_range"] <= 32


def test_2023_test_leaves_out_events_without_enough_wind():
    events = v.load(v.EVENTS_2023)
    assert len(events) == 24 and all(e.cme_id.startswith("2023-") and e.speed_km_s >= 800 for e in events)
    result = v.compare(events, v.load(), members=500)
    assert (result["events"], result["left_out"]) == (23, 1)


def test_wind_is_the_mean_of_the_whole_hours_before_launch():
    launch = datetime(2023, 3, 2, 10, 45)
    speeds = {datetime(2023, 3, 2, hour): 400.0 + hour for hour in range(0, 12)}
    wind, hours = add_wind.wind_before(speeds, launch)
    assert hours == 10 and wind == pytest.approx(404.5)  # 00:00 to 09:00; the launch hour is excluded
    assert add_wind.wind_before({}, launch) == (None, 0)
