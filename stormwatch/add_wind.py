"""Add the measured solar-wind speed to an event table, from NASA's hourly OMNI files.

    python -m stormwatch.add_wind stormwatch/data/cme_arrivals_2023.csv omni2_2022.dat omni2_2023.dat

OMNI files: https://spdf.gsfc.nasa.gov/pub/data/omni/low_res_omni/ (format in omni2.text).
The value is the mean flow speed over the 24 whole hours before the CME passed 21.5 solar radii,
so it uses nothing measured after launch. `wind_hours` counts the hours with data.
"""

from __future__ import annotations

import csv
import sys
from datetime import datetime, timedelta
from pathlib import Path

HOURS = 24
SPEED_COLUMN = 24  # zero-based; word 25 in omni2.text, "Plasma (Flow) speed", km/s
MISSING = 9999.0


def read_omni(paths: list[Path]) -> dict[datetime, float]:
    speeds: dict[datetime, float] = {}
    for path in paths:
        for line in path.read_text(encoding="ascii").splitlines():
            words = line.split()
            speed = float(words[SPEED_COLUMN])
            if speed < MISSING:
                year, day, hour = (int(word) for word in words[:3])
                speeds[datetime(year, 1, 1) + timedelta(days=day - 1, hours=hour)] = speed
    return speeds


def wind_before(speeds: dict[datetime, float], launch: datetime) -> tuple[float | None, int]:
    end = launch.replace(minute=0, second=0, microsecond=0)
    found = [speeds[t] for t in (end - timedelta(hours=n) for n in range(1, HOURS + 1)) if t in speeds]
    return (sum(found) / len(found) if found else None), len(found)


def add(table: Path, omni: list[Path]) -> None:
    speeds = read_omni(omni)
    with table.open(newline="", encoding="utf-8") as handle:
        rows = list(csv.DictReader(handle))
    for row in rows:
        wind, hours = wind_before(speeds, datetime.strptime(row["time_21_5"], "%Y-%m-%dT%H:%MZ"))
        row["wind_km_s"] = "" if wind is None else f"{wind:.1f}"
        row["wind_hours"] = hours
    with table.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


if __name__ == "__main__":
    add(Path(sys.argv[1]), [Path(p) for p in sys.argv[2:]])
