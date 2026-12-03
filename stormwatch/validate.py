"""Check the drag-based model against observed CME shock arrivals.

    python -m stormwatch.validate

Events (stormwatch/data/cme_arrivals_2024.csv) come from NASA CCMC's DONKI database. The rule was
fixed before any results were seen: every CME of 2024 with a most-accurate speed of 800 km/s or more
that DONKI links to an interplanetary shock at Earth; where several CMEs link to one shock, the
fastest. Observed time runs from the CME passing 21.5 solar radii to the shock's arrival.

Nothing is fitted to these events: wind speed and drag are the model's fixed defaults.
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
START_KM = 21.5 * f.SOLAR_RADIUS_KM
WEB_JSON = Path(__file__).resolve().parent.parent / "web" / "data" / "storm_validation.json"


@dataclass(frozen=True)
class Event:
    cme_id: str
    speed_km_s: float
    observed_h: float


def load(path: Path = EVENTS) -> list[Event]:
    with path.open(newline="", encoding="utf-8") as handle:
        return [Event(r["cme_id"], float(r["speed_km_s"]), float(r["observed_hours"])) for r in csv.DictReader(handle)]


def errors(predicted: np.ndarray, observed: np.ndarray) -> dict[str, float]:
    """Hours; a positive bias means the model says the shock arrives later than it did."""
    difference = predicted - observed
    return {
        "bias_h": float(difference.mean()),
        "mae_h": float(np.abs(difference).mean()),
        "rmse_h": float(np.sqrt((difference**2).mean())),
    }


def validate(events: list[Event], members: int = 20_000, seed: int = 42) -> dict:
    observed = np.array([e.observed_h for e in events])
    speeds = np.array([e.speed_km_s for e in events])
    distance = f.AU_KM - START_KM
    model = f.transit_time(speeds, f.DEFAULT_WIND_KM_S, f.GAMMA_PER_KM, distance) / 3600

    inside = 0
    for event in events:
        hours, _ = f.ensemble(event.speed_km_s, members=members, seed=seed, distance=distance)
        low, high = np.percentile(hours, [10, 90])
        inside += bool(low <= event.observed_h <= high)

    # Two yardsticks the model has to beat to be worth anything.
    mean_others = (observed.sum() - observed) / (len(observed) - 1)  # leave the event itself out
    constant = distance / speeds / 3600
    return {
        "events": len(events),
        "drag_model": errors(model, observed),
        "always_the_average": errors(mean_others, observed),
        "constant_speed": errors(constant, observed),
        "inside_80_percent_range": inside,
    }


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
        "events": [
            {"date": e.cme_id[:10], "speed_km_s": round(e.speed_km_s), "observed_h": e.observed_h, "predicted_h": round(float(p), 2)}
            for e, p in zip(events, predicted)
        ],
    }


def main() -> None:
    if "--write" in sys.argv:
        WEB_JSON.write_text(json.dumps(web_payload(), separators=(",", ":")), encoding="utf-8")
        print(f"wrote {WEB_JSON.name}")
    result = validate(load())
    print(f"{result['events']} events, 2024")
    for name in ("drag_model", "always_the_average", "constant_speed"):
        e = result[name]
        print(f"{name:20} bias {e['bias_h']:+6.1f} h   mean absolute error {e['mae_h']:5.1f} h   RMSE {e['rmse_h']:5.1f} h")
    share = result["inside_80_percent_range"] / result["events"]
    print(f"inside the ensemble's 80% range: {result['inside_80_percent_range']} of {result['events']} ({share:.0%})")


if __name__ == "__main__":
    main()
