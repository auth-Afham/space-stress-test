import json
from datetime import datetime
from pathlib import Path

from stormwatch import feed

DATA = Path(__file__).parent / "data"
WIND = json.loads((DATA / "swpc_wind_sample.json").read_text())
KP = json.loads((DATA / "swpc_kp_sample.json").read_text())


def test_wind_keeps_only_active_spacecraft_with_values():
    records = feed.parse_wind(WIND)
    assert len(records) == 3
    assert {r.source for r in records} == {"SOLAR1"}
    assert records == sorted(records, key=lambda r: r.time)


def test_wind_values_are_parsed():
    first = feed.parse_wind(WIND)[0]
    assert first.time == datetime(2026, 12, 2, 8, 15)
    assert (first.speed_km_s, first.density_cm3) == (376.1, 2.67)


def test_wind_drops_null_and_nonsense_values():
    base = {"time_tag": "2026-12-02T08:00:00", "active": True, "source": "X"}
    rows = [
        {**base, "proton_speed": None, "proton_density": 2.0},
        {**base, "proton_speed": 400.0, "proton_density": None},
        {**base, "proton_speed": -5.0, "proton_density": 2.0},
        {**base, "proton_speed": float("nan"), "proton_density": 2.0},
        {**base, "proton_speed": "400", "proton_density": 2.0},
        {**base, "time_tag": "not a time", "proton_speed": 400.0, "proton_density": 2.0},
    ]
    assert feed.parse_wind(rows) == []


def test_wind_duplicates_collapse_and_order_is_fixed():
    def row(minute, speed):
        return {"time_tag": f"2026-12-02T08:0{minute}:00", "active": True, "source": "X",
                "proton_speed": speed, "proton_density": 3.0}

    parsed = feed.parse_wind([row(2, 400.0), row(1, 390.0), row(2, 401.0)])
    assert [r.time.minute for r in parsed] == [1, 2]


def test_empty_or_wrong_shaped_responses_give_nothing():
    for bad in ([], {}, None, "oops", [1, 2, 3]):
        assert feed.parse_wind(bad) == []
        assert feed.parse_kp(bad) == []


def test_kp_is_parsed_in_order_and_range_checked():
    records = feed.parse_kp(KP)
    assert len(records) == 5 and records[0].kp == 3.0
    bad = [{"time_tag": "2026-12-02T00:00:00", "Kp": 12.0}, {"time_tag": "2026-12-02T03:00:00", "Kp": None}]
    assert feed.parse_kp(bad) == []


def test_append_new_skips_rows_already_logged(tmp_path):
    path = tmp_path / "kp.csv"
    header = ["time_utc", "kp"]
    assert feed.append_new(path, header, [["a", 1], ["b", 2]]) == 2
    assert feed.append_new(path, header, [["b", 2], ["c", 3]]) == 1
    assert feed.append_new(path, header, [["c", 3]]) == 0
    assert [row[0] for row in feed.read_log(path)] == ["a", "b", "c"]


def test_hourly_wind_averages_each_hour():
    hours = feed.hourly_wind(feed.parse_wind(WIND))
    assert len(hours) == 1 and hours[0]["time"] == "2026-12-02T08:00:00"
    assert hours[0]["speed_km_s"] == round((380.1 + 379.6 + 376.1) / 3, 1)


def test_web_json_keeps_only_the_last_days():
    old = feed.KpRecord(datetime(2026, 11, 1), 2.0)
    new = feed.KpRecord(datetime(2026, 12, 2), 5.0)
    payload = feed.build_web_json([], [old, new], days=7)
    assert payload["kp"] == [{"time": "2026-12-02T00:00:00", "kp": 5.0}]
    assert payload["updated"] == "2026-12-02T00:00:00"
    assert feed.build_web_json([], [])["updated"] is None


def _payload(updated, wind=(), kp=()):
    return {"updated": updated, "wind": list(wind), "kp": list(kp)}


def _hour(time, speed, samples):
    return {"time": time, "speed_km_s": speed, "density_cm3": 1.0, "samples": samples}


def test_merge_keeps_history_and_prefers_the_fuller_hour():
    old = _payload("2026-12-02T08:00:00", [_hour("2026-12-01T08:00:00", 300.0, 60), _hour("2026-12-02T07:00:00", 310.0, 60)])
    new = _payload("2026-12-02T14:00:00", [_hour("2026-12-02T07:00:00", 999.0, 3), _hour("2026-12-02T13:00:00", 320.0, 60)])
    merged = feed.merge_payload(old, new)
    assert [row["speed_km_s"] for row in merged["wind"]] == [300.0, 310.0, 320.0]
    assert merged["updated"] == "2026-12-02T14:00:00"


def test_merge_drops_old_days_and_survives_an_empty_fetch():
    old = _payload("2026-12-02T00:00:00", kp=[{"time": "2026-11-20T00:00:00", "kp": 1.0}, {"time": "2026-12-01T00:00:00", "kp": 2.0}])
    merged = feed.merge_payload(old, _payload(None))
    assert [row["kp"] for row in merged["kp"]] == [2.0]
    assert feed.merge_payload({}, _payload(None))["updated"] is None
