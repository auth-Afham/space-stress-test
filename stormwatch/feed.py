"""Fetch, parse and log NOAA SWPC solar-wind and Kp data.

    python -m stormwatch.feed            # fetch, append new rows to the CSV logs, write the web JSON

Only the standard library is used. Timestamps are UTC, written without a zone suffix as NOAA does.
"""

from __future__ import annotations

import argparse
import csv
import json
import urllib.request
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path

WIND_URL = "https://services.swpc.noaa.gov/json/rtsw/rtsw_wind_1m.json"
KP_URL = "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json"
TIME_FORMAT = "%Y-%m-%dT%H:%M:%S"

ROOT = Path(__file__).resolve().parent.parent
LOG_DIR = ROOT / "stormwatch" / "logs"
WEB_JSON = ROOT / "web" / "data" / "spaceweather.json"


@dataclass(frozen=True)
class WindRecord:
    time: datetime
    speed_km_s: float
    density_cm3: float
    source: str


@dataclass(frozen=True)
class KpRecord:
    time: datetime
    kp: float


def _number(value) -> float | None:
    """A finite number, or None for null, text or anything that is not a number."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    return float(value) if value == value and abs(value) != float("inf") else None


def _time(value) -> datetime | None:
    try:
        return datetime.strptime(str(value), TIME_FORMAT)
    except ValueError:
        return None


def parse_wind(rows) -> list[WindRecord]:
    """Solar-wind rows from the spacecraft NOAA marks active, oldest first, without duplicates.

    The feed also carries older spacecraft (`active` false) and rows whose speed or density is
    null. Both are dropped, since mixing sources would put steps in the series.
    """
    if not isinstance(rows, list):
        return []
    found: dict[datetime, WindRecord] = {}
    for row in rows:
        if not isinstance(row, dict) or row.get("active") is not True:
            continue
        when = _time(row.get("time_tag"))
        speed = _number(row.get("proton_speed"))
        density = _number(row.get("proton_density"))
        if when is None or speed is None or density is None or speed <= 0 or density < 0:
            continue
        found[when] = WindRecord(when, speed, density, str(row.get("source", "")))
    return [found[when] for when in sorted(found)]


def parse_kp(rows) -> list[KpRecord]:
    """Kp rows (0 to 9), oldest first, without duplicates. Invalid or out-of-range rows are dropped."""
    if not isinstance(rows, list):
        return []
    found: dict[datetime, KpRecord] = {}
    for row in rows:
        if not isinstance(row, dict):
            continue
        when, kp = _time(row.get("time_tag")), _number(row.get("Kp"))
        if when is None or kp is None or not 0 <= kp <= 9:
            continue
        found[when] = KpRecord(when, kp)
    return [found[when] for when in sorted(found)]


def fetch_json(url: str, timeout: float = 30):
    request = urllib.request.Request(url, headers={"User-Agent": "space-stress-test-stormwatch"})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.load(response)


def append_new(path: Path, header: list[str], rows: list[list]) -> int:
    """Append rows whose first column (the time) is not already in the CSV. Returns how many were added."""
    path.parent.mkdir(parents=True, exist_ok=True)
    seen: set[str] = set()
    if path.exists():
        with path.open(newline="", encoding="utf-8") as handle:
            seen = {line[0] for line in csv.reader(handle) if line}
    new = [row for row in rows if row[0] not in seen]
    if not new:
        return 0
    with path.open("a", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle)
        if not seen:
            writer.writerow(header)
        writer.writerows(new)
    return len(new)


def read_log(path: Path) -> list[list[str]]:
    if not path.exists():
        return []
    with path.open(newline="", encoding="utf-8") as handle:
        return list(csv.reader(handle))[1:]


def hourly_wind(records: list[WindRecord]) -> list[dict]:
    """Mean speed and density per UTC hour."""
    buckets: dict[datetime, list[WindRecord]] = defaultdict(list)
    for record in records:
        buckets[record.time.replace(minute=0, second=0)].append(record)
    return [
        {
            "time": hour.strftime(TIME_FORMAT),
            "speed_km_s": round(sum(r.speed_km_s for r in group) / len(group), 1),
            "density_cm3": round(sum(r.density_cm3 for r in group) / len(group), 2),
            "samples": len(group),
        }
        for hour, group in sorted(buckets.items())
    ]


def build_web_json(wind: list[WindRecord], kp: list[KpRecord], days: int = 7) -> dict:
    """The last `days` days of data, ready for the chart page."""
    latest = max([r.time for r in wind] + [r.time for r in kp], default=None)
    if latest is None:
        return {"updated": None, "wind": [], "kp": []}
    cutoff = latest - timedelta(days=days)
    return {
        "updated": latest.strftime(TIME_FORMAT),
        "source": "NOAA Space Weather Prediction Center",
        "wind": hourly_wind([r for r in wind if r.time >= cutoff]),
        "kp": [{"time": r.time.strftime(TIME_FORMAT), "kp": r.kp} for r in kp if r.time >= cutoff],
    }


def merge_payload(old: dict, new: dict, days: int = 7) -> dict:
    """Join the published data with a new fetch, so history survives without the local CSV logs.

    NOAA's wind feed covers about a day, so the first hour of a fetch is often partial. For an hour
    present in both, the mean built from more samples wins. For Kp the newer value wins.
    """
    wind = {row["time"]: row for row in old.get("wind", [])}
    for row in new.get("wind", []):
        if row["time"] not in wind or row.get("samples", 0) >= wind[row["time"]].get("samples", 0):
            wind[row["time"]] = row
    kp = {row["time"]: row for row in [*old.get("kp", []), *new.get("kp", [])]}
    stamps = [t for t in (old.get("updated"), new.get("updated")) if t]
    if not stamps:
        return {"updated": None, "wind": [], "kp": []}
    latest = max(stamps)
    cutoff = (datetime.strptime(latest, TIME_FORMAT) - timedelta(days=days)).strftime(TIME_FORMAT)
    return {
        "updated": latest,
        "source": "NOAA Space Weather Prediction Center",
        "wind": [wind[t] for t in sorted(wind) if t >= cutoff],
        "kp": [kp[t] for t in sorted(kp) if t >= cutoff],
    }


def run(log_dir: Path = LOG_DIR, web_json: Path = WEB_JSON) -> dict:
    wind = parse_wind(fetch_json(WIND_URL))
    kp = parse_kp(fetch_json(KP_URL))
    added_wind = append_new(
        log_dir / "wind.csv",
        ["time_utc", "speed_km_s", "density_cm3", "source"],
        [[r.time.strftime(TIME_FORMAT), r.speed_km_s, r.density_cm3, r.source] for r in wind],
    )
    added_kp = append_new(
        log_dir / "kp.csv", ["time_utc", "kp"], [[r.time.strftime(TIME_FORMAT), r.kp] for r in kp]
    )
    all_wind = [
        WindRecord(datetime.strptime(t, TIME_FORMAT), float(s), float(d), src)
        for t, s, d, src in read_log(log_dir / "wind.csv")
    ]
    all_kp = [KpRecord(datetime.strptime(t, TIME_FORMAT), float(k)) for t, k in read_log(log_dir / "kp.csv")]
    published = json.loads(web_json.read_text(encoding="utf-8")) if web_json.exists() else {}
    payload = merge_payload(published, build_web_json(all_wind, all_kp))
    web_json.parent.mkdir(parents=True, exist_ok=True)
    web_json.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")
    return {"wind_added": added_wind, "kp_added": added_kp, "updated": payload["updated"]}


def main() -> None:
    argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter).parse_args()
    print(run())


if __name__ == "__main__":
    main()
