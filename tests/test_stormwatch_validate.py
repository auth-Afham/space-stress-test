import numpy as np

from stormwatch import validate as v


def test_event_table_follows_the_stated_rule():
    events = v.load()
    assert len(events) == 31
    assert len({e.cme_id for e in events}) == 31
    assert all(e.cme_id.startswith("2024-") and e.speed_km_s >= 800 and 0 < e.observed_h < 168 for e in events)


def test_error_measures():
    result = v.errors(np.array([12.0, 8.0]), np.array([10.0, 10.0]))
    assert result == {"bias_h": 0.0, "mae_h": 2.0, "rmse_h": 2.0}


def test_validation_runs_and_the_model_beats_constant_speed():
    result = v.validate(v.load(), members=2000)
    assert result["events"] == 31
    assert result["drag_model"]["mae_h"] < result["constant_speed"]["mae_h"]
    assert 0 <= result["inside_80_percent_range"] <= 31
