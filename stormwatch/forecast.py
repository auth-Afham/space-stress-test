"""CME arrival time at Earth with the drag-based model, as a single run and as an ensemble.

    python -m stormwatch.forecast --speed 1000
    python -m stormwatch.forecast --speed 1000 --members 200000 --workers 4 --benchmark

Drag-based model (Vrsnak et al. 2013, Solar Physics 285): beyond about 20 solar radii a coronal mass
ejection is pushed or braked toward the solar-wind speed w,

    dv/dt = -gamma (v - w) |v - w|

which has a closed-form solution. This is a first-order teaching model with assumed spreads. Checked
against real events in validate.py, with large errors; do not use it for decisions.
"""

from __future__ import annotations

import argparse
import json
import time
from multiprocessing import Pool

import numpy as np

from stormwatch.feed import WEB_JSON

SOLAR_RADIUS_KM = 695_700.0
AU_KM = 149_597_870.7
START_KM = 20 * SOLAR_RADIUS_KM
DISTANCE_KM = AU_KM - START_KM
GAMMA_PER_KM = 0.5e-7          # typical drag parameter; published values run from about 0.1 to 2 e-7
DEFAULT_WIND_KM_S = 400.0
SPEED_SIGMA = 0.10             # relative spread of the measured CME speed (assumed)
GAMMA_LOG_SIGMA = 0.5          # spread of ln(gamma) (assumed)
WIND_SIGMA_KM_S = 50.0         # spread of the background wind speed (assumed)


def travelled(t, v0, wind, gamma):
    """Distance covered after t seconds, km. Works on numbers or numpy arrays."""
    dv = np.asarray(v0, dtype=float) - wind
    sign = np.where(dv >= 0, 1.0, -1.0)
    return sign / gamma * np.log1p(sign * gamma * dv * t) + wind * t


def speed_at(t, v0, wind, gamma):
    """Speed after t seconds, km/s."""
    dv = np.asarray(v0, dtype=float) - wind
    return dv / (1 + gamma * np.abs(dv) * t) + wind


def transit_time(v0, wind, gamma, distance=DISTANCE_KM):
    """Seconds to cover `distance`, found by bisection (distance only ever increases with time)."""
    v0, wind, gamma = np.broadcast_arrays(*(np.asarray(x, dtype=float) for x in (v0, wind, gamma)))
    if np.any(v0 <= 0) or np.any(wind <= 0) or np.any(gamma <= 0):
        raise ValueError("speeds and drag must be positive")
    low = np.zeros(v0.shape)
    high = distance / np.minimum(v0, wind)  # the speed never drops below the slower of the two
    for _ in range(60):
        middle = (low + high) / 2
        short = travelled(middle, v0, wind, gamma) < distance
        low = np.where(short, middle, low)
        high = np.where(short, high, middle)
    return (low + high) / 2


def _members(job):
    """One chunk of the ensemble: (arrival hours, arrival speeds)."""
    seed, count, v0, wind, gamma, distance = job
    rng = np.random.default_rng(seed)
    speeds = np.maximum(rng.normal(v0, SPEED_SIGMA * v0, count), 100.0)
    winds = np.maximum(rng.normal(wind, WIND_SIGMA_KM_S, count), 200.0)
    gammas = gamma * np.exp(rng.normal(0.0, GAMMA_LOG_SIGMA, count))
    seconds = transit_time(speeds, winds, gammas, distance)
    return seconds / 3600, speed_at(seconds, speeds, winds, gammas)


def ensemble(v0, wind=DEFAULT_WIND_KM_S, gamma=GAMMA_PER_KM, members=10_000, workers=1, seed=42, chunks=16,
             distance=DISTANCE_KM):
    """Perturbed forecasts. The result depends on the seed, not on how many workers ran it."""
    if members < 1:
        raise ValueError("members must be at least 1")
    sizes = [members // chunks + (1 if i < members % chunks else 0) for i in range(chunks)]
    seeds = np.random.SeedSequence(seed).spawn(chunks)
    jobs = [(s, n, v0, wind, gamma, distance) for s, n in zip(seeds, sizes) if n]
    if workers > 1:
        with Pool(workers) as pool:
            parts = pool.map(_members, jobs)
    else:
        parts = [_members(job) for job in jobs]
    return np.concatenate([p[0] for p in parts]), np.concatenate([p[1] for p in parts])


def latest_wind(path=WEB_JSON) -> float | None:
    """The newest hourly solar-wind speed from the published feed, if there is one."""
    try:
        return float(json.loads(path.read_text(encoding="utf-8"))["wind"][-1]["speed_km_s"])
    except (OSError, ValueError, KeyError, IndexError):
        return None


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--speed", type=float, required=True, help="CME speed at 20 solar radii, km/s")
    parser.add_argument("--wind", type=float, help="solar-wind speed, km/s (default: newest NOAA reading)")
    parser.add_argument("--gamma", type=float, default=GAMMA_PER_KM, help="drag parameter, 1/km")
    parser.add_argument("--members", type=int, default=10_000)
    parser.add_argument("--workers", type=int, default=1)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--benchmark", action="store_true", help="time 1, 2, 4 and 8 workers")
    args = parser.parse_args()
    wind = args.wind or latest_wind() or DEFAULT_WIND_KM_S

    seconds = float(transit_time(args.speed, wind, args.gamma))
    print(f"CME {args.speed:.0f} km/s, wind {wind:.0f} km/s")
    print(f"single run: arrives after {seconds / 3600:.1f} h at {float(speed_at(seconds, args.speed, wind, args.gamma)):.0f} km/s")
    hours, speeds = ensemble(args.speed, wind, args.gamma, args.members, args.workers, args.seed)
    low, mid, high = np.percentile(hours, [10, 50, 90])
    print(f"ensemble of {args.members}: median {mid:.1f} h, 80% between {low:.1f} and {high:.1f} h, "
          f"median arrival speed {np.median(speeds):.0f} km/s")
    if args.benchmark:
        base = None
        for workers in (1, 2, 4, 8):
            begin = time.perf_counter()
            ensemble(args.speed, wind, args.gamma, args.members, workers, args.seed)
            took = time.perf_counter() - begin
            base = base or took
            print(f"{workers} workers: {took:.2f} s, speedup {base / took:.2f}x")


if __name__ == "__main__":
    main()
