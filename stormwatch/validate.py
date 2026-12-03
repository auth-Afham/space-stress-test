"""Check the drag-based model against observed CME shock arrivals.

    python -m stormwatch.validate            # print the results
    python -m stormwatch.validate --write    # also refresh the website's copy

Events (stormwatch/data/cme_arrivals_2024.csv) come from NASA CCMC's DONKI database. The rule was
fixed before any results were seen: every CME of 2024 with a most-accurate speed of 800 km/s or more
that DONKI links to an interplanetary shock at Earth; where several CMEs link to one shock, the
fastest. Observed time runs from the CME passing 21.5 solar radii to the shock's arrival.

Nothing is fitted to these events. The model is run with a fixed 400 km/s wind, and again with the
wind measured in the 24 hours before each launch (see add_wind.py). The 2023 events were a test
planned and committed before they were fetched (see README.md).
"""

from __future__ import annotations

import csv
import json
import sys
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from stormwatch import forecast as f

EVENTS = Path(__file__).parent / "data" / "cme_arrivals_2024.csv"
EVENTS_2023 = EVENTS.with_name("cme_arrivals_2023.csv")
MIN_WIND_HOURS = 12
START_KM = 21.5 * f.SOLAR_RADIUS_KM
WEB_JSON = Path(__file__).resolve().parent.parent / "web" / "data" / "storm_validation.json"


@dataclass(frozen=True)
class Event:
    cme_id: str
    speed_km_s: float
    observed_h: float
    wind_km_s: float | None = None
    wind_hours: int = 0


def load(path: Path = EVENTS) -> list[Event]:
    with path.open(newline="", encoding="utf-8") as handle:
        return [
            Event(
                r["cme_id"], float(r["speed_km_s"]), float(r["observed_hours"]),
                float(r["wind_km_s"]) if r.get("wind_km_s") else None, int(r.get("wind_hours") or 0),
            )
            for r in csv.DictReader(handle)
        ]


def errors(predicted: np.ndarray, observed: np.ndarray) -> dict[str, float]:
    """Hours; a positive bias means the model says the shock arrives later than it did."""
    difference = predicted - observed
    return {
        "bias_h": float(difference.mean()),
        "mae_h": float(np.abs(difference).mean()),
        "rmse_h": float(np.sqrt((difference**2).mean())),
    }


def with_wind(events: list[Event]) -> list[Event]:
    """Events with enough measured wind to be compared."""
    return [e for e in events if e.wind_km_s is not None and e.wind_hours >= MIN_WIND_HOURS]


def predict(events: list[Event], measured: bool) -> np.ndarray:
    """Model travel times in hours, with the fixed default wind or each event's measured wind."""
    speeds = np.array([e.speed_km_s for e in events])
    wind = np.array([e.wind_km_s for e in events]) if measured else f.DEFAULT_WIND_KM_S
    return f.transit_time(speeds, wind, f.GAMMA_PER_KM, f.AU_KM - START_KM) / 3600


def covered(events: list[Event], measured: bool, members: int = 20_000, seed: int = 42) -> int:
    """How many observed times fall inside the ensemble's 10th to 90th percentile."""
    inside = 0
    for event in events:
        wind = event.wind_km_s if measured else f.DEFAULT_WIND_KM_S
        hours, _ = f.ensemble(event.speed_km_s, wind, members=members, seed=seed, distance=f.AU_KM - START_KM)
        low, high = np.percentile(hours, [10, 90])
        inside += bool(low <= event.observed_h <= high)
    return inside


def improvement(other: np.ndarray, ours: np.ndarray, observed: np.ndarray, samples: int = 10_000) -> dict:
    """How much smaller our mean absolute error is, in hours, with a 95% bootstrap interval."""
    gain = np.abs(other - observed) - np.abs(ours - observed)
    picks = np.random.default_rng(42).integers(0, len(gain), (samples, len(gain)))
    low, high = np.percentile(gain[picks].mean(axis=1), [2.5, 97.5])
    return {"hours": float(gain.mean()), "low": float(low), "high": float(high)}


def compare(events: list[Event], earlier: list[Event], members: int = 20_000) -> dict:
    """The planned test: measured wind against fixed wind and against the earlier year's average."""
    used = with_wind(events)
    observed = np.array([e.observed_h for e in used])
    fixed, measured = predict(used, False), predict(used, True)
    average = np.full(len(used), np.mean([e.observed_h for e in earlier]))
    return {
        "events": len(used),
        "left_out": len(events) - len(used),
        "measured_wind": errors(measured, observed),
        "fixed_wind": errors(fixed, observed),
        "earlier_average": errors(average, observed),
        "inside_80_measured": covered(used, True, members),
        "inside_80_fixed": covered(used, False, members),
        "gain_over_fixed": improvement(fixed, measured, observed),
        "gain_over_average": improvement(average, measured, observed),
    }


def validate(events: list[Event], members: int = 20_000, seed: int = 42) -> dict:
    observed = np.array([e.observed_h for e in events])
    speeds = np.array([e.speed_km_s for e in events])
    distance = f.AU_KM - START_KM
    model = f.transit_time(speeds, f.DEFAULT_WIND_KM_S, f.GAMMA_PER_KM, distance) / 3600

    # Two yardsticks the model has to beat to be worth anything.
    mean_others = (observed.sum() - observed) / (len(observed) - 1)  # leave the event itself out
    constant = distance / speeds / 3600
    return {
        "events": len(events),
        "drag_model": errors(model, observed),
        "always_the_average": errors(mean_others, observed),
        "constant_speed": errors(constant, observed),
        "inside_80_percent_range": covered(events, False, members, seed),
    }


def rounded_values(value):
    if isinstance(value, float):
        return round(value, 1)
    return {k: rounded_values(v) for k, v in value.items()} if isinstance(value, dict) else value


def web_payload(path: Path = EVENTS) -> dict:
    """The results and per-event predictions the website shows."""
    events = load(path)
    result = validate(events)
    predicted = f.transit_time(
        np.array([e.speed_km_s for e in events]), f.DEFAULT_WIND_KM_S, f.GAMMA_PER_KM, f.AU_KM - START_KM
    ) / 3600
    rounded = {
        name: {key: round(value, 1) for key, value in result[name].items()}
        for name in ("drag_model", "always_the_average", "constant_speed")
    }
    return {
        **rounded,
        "inside_80_percent_range": result["inside_80_percent_range"],
        "test_2023": rounded_values(compare(load(EVENTS_2023), events)),
        "check_2024": rounded_values(compare(events, load(EVENTS_2023))),
        "events": [
            {"date": e.cme_id[:10], "speed_km_s": round(e.speed_km_s), "observed_h": e.observed_h, "predicted_h": round(float(p), 2)}
            for e, p in zip(events, predicted)
        ],
    }


def main() -> None:
    if "--write" in sys.argv:
        WEB_JSON.write_text(json.dumps(web_payload(), separators=(",", ":")), encoding="utf-8")
        print(f"wrote {WEB_JSON.name}")
    for title, events, earlier in (("2023 (planned test)", EVENTS_2023, EVENTS), ("2024 with measured wind", EVENTS, EVENTS_2023)):
        r = compare(load(events), load(earlier))
        print(f"== {title}: {r['events']} events, {r['left_out']} left out")
        for name in ("measured_wind", "fixed_wind", "earlier_average"):
            e = r[name]
            print(f"{name:20} bias {e['bias_h']:+6.1f} h   mean absolute error {e['mae_h']:5.1f} h   RMSE {e['rmse_h']:5.1f} h")
        print(f"inside 80% range: measured {r['inside_80_measured']}, fixed {r['inside_80_fixed']} of {r['events']}")
        for key in ("gain_over_fixed", "gain_over_average"):
            g = r[key]
            print(f"{key:20} {g['hours']:+.1f} h (95% {g['low']:+.1f} to {g['high']:+.1f})")
    result = validate(load())
    print(f"== 2024, fixed wind (original method): {result['events']} events")
    for name in ("drag_model", "always_the_average", "constant_speed"):
        e = result[name]
        print(f"{name:20} bias {e['bias_h']:+6.1f} h   mean absolute error {e['mae_h']:5.1f} h   RMSE {e['rmse_h']:5.1f} h")
    share = result["inside_80_percent_range"] / result["events"]
    print(f"inside the ensemble's 80% range: {result['inside_80_percent_range']} of {result['events']} ({share:.0%})")


if __name__ == "__main__":
    main()
