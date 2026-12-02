#!/usr/bin/env python3
"""
Daily HPC practice script: three exercises on real public data, feeding the tracker sheet.

  1. Earthquake Monte Carlo  - fit the Gutenberg-Richter law (b-value) to the USGS M4.5+
                               weekly catalog, simulate many synthetic days, compare the
                               expected M5.0+ count with what actually happened.
  2. Asteroid flyby integrator - for each NASA/JPL close approach (<= 0.05 au, next 7 days),
                               integrate a two-body flyby around Earth with RK4 and check it
                               reproduces JPL's miss distance. Objects run in parallel.
  3. Parallel parsing         - parse every saved USGS feed across several cores, build a
                               de-duplicated master catalog, and benchmark 1 core vs N cores.

Daily run (appends one row to the CSV that matches the tracker spreadsheet):
  python3 quake_montecarlo.py                    # real data, 1 worker
  python3 quake_montecarlo.py --workers 4        # use 4 CPU cores

Other modes:
  python3 quake_montecarlo.py --rebuild-master --workers 4   # parse all raw_feeds/*.geojson
  python3 quake_montecarlo.py --bench-parse --workers 4      # time 1 core vs 4 cores
  python3 quake_montecarlo.py --demo --workers 2             # offline self-test
  python3 quake_montecarlo.py --demo --bench-parse --workers 2

Requires: Python 3.9+ and numpy.

Read before trusting the numbers:
  * Quakes: assumes magnitudes binned to 0.1, completeness above M4.5, and Poisson daily
    counts at a constant rate. Real quakes cluster (aftershocks), so mild excess is normal.
  * Flyby integrator: Earth-only two-body gravity, using JPL's miss distance and v_inf.
    JPL's own solution is a full N-body fit, so this does NOT independently confirm JPL.
    It checks that YOUR integrator is accurate (error vs the exact analytic orbit) and
    shows how much Earth's gravity bends each path. Many objects pass beyond Earth's Hill
    sphere (~0.01 au), where the Sun matters, so treat the bend as illustrative there.
  * Missing feeds leave cells blank. Nothing is estimated or filled in.
"""
import argparse
import csv
import datetime as dt
import glob
import json
import math
import os
import sys
import time
import urllib.parse
import urllib.request
from multiprocessing import Pool

import numpy as np

USGS_URL = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson"
CAD_URL = "https://ssd-api.jpl.nasa.gov/cad.api"
MC = 4.5            # completeness magnitude (the feed's lower cut)
DM = 0.1            # magnitude bin width
THRESHOLD = 5.0     # the "M5.0+" count the tracker compares
WEEK_DAYS = 7.0
NEO_LIMIT_AU = 0.05
MU_EARTH = 398600.4418       # km^3/s^2
AU_KM = 149597870.7
VERSION = "v2"

CSV_COLUMNS = [
    "Date (UTC)", "Raw data saved?", "M4.5+ quakes (24 h)", "M5.0+ quakes (24 h)",
    "Max quake mag (24 h)", "Max Kp", "Largest flare class", "Greenwich gust (m/s)",
    "Closest asteroid (au)", "Closest asteroid", "NEOs within 0.05 au (7 d)",
    "Feeds failed / stale", "Dataset updated?", "Monte Carlo sim run?",
    "Sim run ID / version", "Fitted b-value", "Sim expected M5.0+ count",
    "Observed minus expected (M5.0+)", "Flyby integrator run?",
    "Integrator max rel. error", "Notes",
]
MASTER_COLUMNS = ["id", "time_utc", "mag", "place", "lon", "lat", "depth_km"]

# Sample rows copied from the NASA/JPL response of 2026-11-16 (des, dist au, v_inf km/s),
# used only by --demo. 2026 QQ8 is very slow (0.2 km/s), so Earth's gravity bends it a lot.
DEMO_NEOS = [
    ("2026 VJ13", 0.009006434046621, 10.4080096967403),
    ("2026 VW15", 0.0131392541619584, 6.02713302501224),
    ("2026 QQ8", 0.00903690120799281, 0.212231240226721),
    ("2026 VB13", 0.0254136235770872, 20.4675333096672),
]


# ================================================================ USGS data in
def fetch_bytes(url, timeout=30):
    req = urllib.request.Request(url, headers={"User-Agent": "hpc-practice/2.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def download_usgs(raw_dir):
    """Download the USGS feed and save the raw response with a UTC timestamp."""
    raw = fetch_bytes(USGS_URL)
    os.makedirs(raw_dir, exist_ok=True)
    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    path = os.path.join(raw_dir, f"usgs_4.5_week_{stamp}.geojson")
    with open(path, "wb") as f:
        f.write(raw)
    return json.loads(raw), path


def parse_geojson(data):
    """Return (generated_ms, records). record = (id, time_ms, mag, place, lon, lat, depth)."""
    generated = int(data["metadata"]["generated"])
    records = []
    for feat in data["features"]:
        p = feat["properties"]
        if p.get("mag") is None or p.get("time") is None:
            continue
        lon, lat, depth = (feat["geometry"]["coordinates"] + [None, None, None])[:3]
        records.append((feat.get("id", ""), int(p["time"]), float(p["mag"]),
                        p.get("place") or "", lon, lat, depth))
    return generated, records


def parse_file(path):
    """Top-level so multiprocessing can use it. Parse one saved feed."""
    with open(path, encoding="utf-8") as f:
        return parse_geojson(json.load(f))


def make_demo_geojson(seed=0, true_b=1.0, rate_per_day=16.5, generated_ms=None):
    """Synthetic week of quakes in USGS geojson shape (true b is known)."""
    rng = np.random.default_rng(seed)
    if generated_ms is None:
        generated_ms = int(dt.datetime.now(dt.timezone.utc).timestamp() * 1000)
    n = rng.poisson(rate_per_day * WEEK_DAYS)
    beta = true_b * math.log(10)
    mags = np.round((MC - DM / 2) + rng.exponential(1 / beta, n), 1)
    mags = mags[mags >= MC - 1e-9]
    times = generated_ms - rng.integers(0, int(WEEK_DAYS * 86_400_000), len(mags))
    feats = [{"id": f"demo{seed}_{i}", "properties": {"mag": float(m), "time": int(t), "place": "synthetic"},
              "geometry": {"coordinates": [float(rng.uniform(-180, 180)), float(rng.uniform(-60, 60)), 10.0]}}
             for i, (m, t) in enumerate(zip(mags, times))]
    return {"metadata": {"generated": generated_ms}, "features": feats}


# ================================================================ master catalog
def _iso(ms):
    return dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def write_master(path, by_id):
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(MASTER_COLUMNS)
        for r in sorted(by_id.values(), key=lambda r: r[1]):
            w.writerow([r[0], _iso(r[1]), r[2], r[3], r[4], r[5], r[6]])


def update_master(path, records):
    """Append only events not already present (matched by USGS id). Returns count added."""
    seen = set()
    if os.path.exists(path):
        with open(path, newline="", encoding="utf-8") as f:
            seen = {row[0] for row in csv.reader(f) if row}
    new = [r for r in records if r[0] not in seen]
    exists = os.path.exists(path)
    with open(path, "a", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        if not exists:
            w.writerow(MASTER_COLUMNS)
        for r in new:
            w.writerow([r[0], _iso(r[1]), r[2], r[3], r[4], r[5], r[6]])
    return len(new)


def rebuild_master(raw_dir, master_path, workers):
    files = sorted(glob.glob(os.path.join(raw_dir, "*.geojson")))
    if not files:
        sys.exit(f"No .geojson files in {raw_dir}. Run the daily script first.")
    t0 = time.perf_counter()
    if workers > 1:
        with Pool(workers) as pool:
            parsed = pool.map(parse_file, files, chunksize=max(1, len(files) // (workers * 4)))
    else:
        parsed = [parse_file(p) for p in files]
    by_id = {}
    for _, recs in parsed:               # files sorted by name = by date; later files win
        for r in recs:
            by_id[r[0]] = r
    write_master(master_path, by_id)
    print(f"Parsed {len(files)} files with {workers} worker(s) in {time.perf_counter() - t0:.3f} s")
    print(f"Master catalog: {len(by_id)} unique events -> {master_path}")


def bench_parse(raw_dir, repeats, workers, demo):
    if demo:
        os.makedirs(raw_dir, exist_ok=True)
        have = glob.glob(os.path.join(raw_dir, "*.geojson"))
        for i in range(len(have), 12):
            with open(os.path.join(raw_dir, f"demo_{i:02d}.geojson"), "w") as f:
                json.dump(make_demo_geojson(seed=100 + i), f)
    files = sorted(glob.glob(os.path.join(raw_dir, "*.geojson")))
    if not files:
        sys.exit(f"No .geojson files in {raw_dir}. Run the daily script first, or use --demo.")
    jobs = files * repeats
    t0 = time.perf_counter()
    for j in jobs:
        parse_file(j)
    t1 = time.perf_counter() - t0
    t0 = time.perf_counter()
    with Pool(workers) as pool:
        pool.map(parse_file, jobs, chunksize=max(1, len(jobs) // (workers * 4)))
    tn = time.perf_counter() - t0
    speedup = t1 / tn if tn > 0 else float("nan")
    print(f"Files: {len(files)} x {repeats} repeats = {len(jobs)} parses")
    print(f"1 core:        {t1:.3f} s")
    print(f"{workers} workers:     {tn:.3f} s")
    print(f"Speedup:       {speedup:.2f}x   Efficiency: {speedup / workers:.0%}")
    print("Log these in the 'HPC Practice' sheet. Small files mean process start-up and data")
    print("copying can dominate, so speedup below the worker count (even below 1x) is normal.")
    print("Raise --repeats, or use bigger files, to see the benefit grow.")


# ================================================================ quake Monte Carlo
def fit_b_value(mags):
    """Aki-Utsu maximum-likelihood b-value for binned magnitudes >= MC."""
    m = mags[mags >= MC - 1e-9]
    if len(m) < 30:
        raise ValueError(f"Only {len(m)} events at M>={MC}; need at least 30 for a stable b-value.")
    b = math.log10(math.e) / (m.mean() - (MC - DM / 2))
    return b, b / math.sqrt(len(m)), len(m)


def simulate_chunk(args):
    """Simulate n synthetic days; return the M5.0+ count for each day."""
    seed_seq, n_days, rate, beta, cut = args
    rng = np.random.default_rng(seed_seq)
    per_day = rng.poisson(rate, n_days)
    total = int(per_day.sum())
    m = (MC - DM / 2) + rng.exponential(1.0 / beta, total)
    day_index = np.repeat(np.arange(n_days), per_day)
    big = (m >= cut).astype(float)       # cut = 4.95 matches M>=5.0 after rounding
    return np.bincount(day_index, weights=big, minlength=n_days)


def run_monte_carlo(rate, b, n_sims, workers, seed):
    beta = b * math.log(10)
    cut = THRESHOLD - DM / 2
    chunks = max(workers, 1) * 4
    sizes = [n_sims // chunks + (1 if i < n_sims % chunks else 0) for i in range(chunks)]
    seeds = np.random.SeedSequence(seed).spawn(chunks)   # independent streams per chunk
    jobs = [(s, n, rate, beta, cut) for s, n in zip(seeds, sizes) if n > 0]
    if workers > 1:
        with Pool(workers) as pool:
            parts = pool.map(simulate_chunk, jobs)
    else:
        parts = [simulate_chunk(j) for j in jobs]
    return np.concatenate(parts)


# ================================================================ asteroid flyby integrator
def fetch_neos(day):
    """JPL close approaches within NEO_LIMIT_AU over 7 days from `day` (a date)."""
    q = urllib.parse.urlencode({"date-min": day.isoformat(),
                                "date-max": (day + dt.timedelta(days=7)).isoformat(),
                                "dist-max": NEO_LIMIT_AU})
    data = json.loads(fetch_bytes(f"{CAD_URL}?{q}"))
    cols = data["fields"]
    out = []
    for row in data["data"]:
        d = dict(zip(cols, row))
        out.append((d["des"], float(d["dist"]), float(d["v_inf"])))
    return out


def _acc(x, y):
    r2 = x * x + y * y
    r3 = r2 * math.sqrt(r2)
    return -MU_EARTH * x / r3, -MU_EARTH * y / r3


def flyby(args):
    """
    Two-body hyperbolic flyby around Earth, integrated with RK4 and an adaptive step
    dt = eta * r / v. The start state comes from the exact analytic orbit at r0 = 30 q, so
    the true periapsis distance is exactly JPL's miss distance q. We then check how well
    the integrator recovers it, and how well it conserves energy.
    """
    des, dist_au, v_inf, eta = args
    q = dist_au * AU_KM
    a = MU_EARTH / v_inf ** 2
    e = 1.0 + q / a
    p = q * (1.0 + e)
    h = math.sqrt(MU_EARTH * p)
    r0 = 30.0 * q
    nu = -math.acos((p / r0 - 1.0) / e)               # incoming branch
    x, y = r0 * math.cos(nu), r0 * math.sin(nu)
    vx, vy = -(MU_EARTH / h) * math.sin(nu), (MU_EARTH / h) * (e + math.cos(nu))
    e0 = 0.5 * (vx * vx + vy * vy) - MU_EARTH / r0
    rmin, steps = math.hypot(x, y), 0
    while steps < 2_000_000:
        r, v = math.hypot(x, y), math.hypot(vx, vy)
        dt_ = eta * r / v
        k1x, k1y, k1vx, k1vy = vx, vy, *_acc(x, y)
        ax, ay = _acc(x + 0.5 * dt_ * k1x, y + 0.5 * dt_ * k1y)
        k2x, k2y, k2vx, k2vy = vx + 0.5 * dt_ * k1vx, vy + 0.5 * dt_ * k1vy, ax, ay
        ax, ay = _acc(x + 0.5 * dt_ * k2x, y + 0.5 * dt_ * k2y)
        k3x, k3y, k3vx, k3vy = vx + 0.5 * dt_ * k2vx, vy + 0.5 * dt_ * k2vy, ax, ay
        ax, ay = _acc(x + dt_ * k3x, y + dt_ * k3y)
        k4x, k4y, k4vx, k4vy = vx + dt_ * k3vx, vy + dt_ * k3vy, ax, ay
        x += dt_ / 6 * (k1x + 2 * k2x + 2 * k3x + k4x)
        y += dt_ / 6 * (k1y + 2 * k2y + 2 * k3y + k4y)
        vx += dt_ / 6 * (k1vx + 2 * k2vx + 2 * k3vx + k4vx)
        vy += dt_ / 6 * (k1vy + 2 * k2vy + 2 * k3vy + k4vy)
        steps += 1
        r = math.hypot(x, y)
        rmin = min(rmin, r)
        if r >= r0 and (x * vx + y * vy) > 0:
            break
    e1 = 0.5 * (vx * vx + vy * vy) - MU_EARTH / math.hypot(x, y)
    return {"des": des, "q_km": q, "e": e, "steps": steps,
            "rel_err_q": abs(rmin - q) / q,
            "energy_drift": abs(e1 - e0) / abs(e0),
            "deflection_deg": math.degrees(2.0 * math.asin(1.0 / e))}


def run_flybys(neos, workers, eta):
    jobs = [(d, dist, v, eta) for d, dist, v in neos if v > 0 and dist > 0]
    if workers > 1 and len(jobs) > 1:
        with Pool(workers) as pool:
            return pool.map(flyby, jobs)
    return [flyby(j) for j in jobs]


# ================================================================ CSV row
def append_row(csv_path, row):
    exists = os.path.exists(csv_path)
    if exists:
        with open(csv_path, newline="", encoding="utf-8") as f:
            if any(r and r[0] == row["Date (UTC)"] for r in csv.reader(f)):
                print(f"Row for {row['Date (UTC)']} already in {csv_path}; not appending a duplicate.")
                return False
    with open(csv_path, "a", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=CSV_COLUMNS)
        if not exists:
            w.writeheader()
        w.writerow(row)
    return True


# ================================================================ main
def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--input", help="saved USGS geojson instead of downloading")
    ap.add_argument("--demo", action="store_true", help="offline self-test (synthetic quakes + sample asteroids)")
    ap.add_argument("--sims", type=int, default=200_000, help="number of synthetic days")
    ap.add_argument("--workers", type=int, default=1, help="CPU processes to use")
    ap.add_argument("--seed", type=int, default=42, help="random seed (recorded in the run ID)")
    ap.add_argument("--eta", type=float, default=0.005, help="flyby integrator step factor (smaller = more accurate)")
    ap.add_argument("--skip-asteroids", action="store_true", help="skip the JPL fetch and flyby integrator")
    ap.add_argument("--csv", default="tracker_rows.csv", help="CSV to append the daily row to")
    ap.add_argument("--raw-dir", default="raw_feeds", help="where downloaded feeds are saved")
    ap.add_argument("--master", default="master_catalog.csv", help="de-duplicated quake catalog")
    ap.add_argument("--rebuild-master", action="store_true", help="parse all saved feeds in parallel and rebuild the master catalog")
    ap.add_argument("--bench-parse", action="store_true", help="benchmark parsing on 1 core vs --workers cores")
    ap.add_argument("--repeats", type=int, default=50, help="times to repeat each file in --bench-parse")
    ap.add_argument("--notes", default="", help="text for the Notes column")
    args = ap.parse_args()

    raw_dir = "demo_feeds" if (args.demo and args.bench_parse) else args.raw_dir
    if args.rebuild_master:
        return rebuild_master(raw_dir, args.master, args.workers)
    if args.bench_parse:
        return bench_parse(raw_dir, args.repeats, max(args.workers, 2), args.demo)

    # ---- 1. quake data in
    raw_saved, feed_notes = "No", []
    if args.demo:
        generated, records = parse_geojson(make_demo_geojson(args.seed))
        feed_notes.append("DEMO synthetic quakes and sample JPL rows, not live data")
    elif args.input:
        generated, records = parse_file(args.input)
    else:
        try:
            data, path = download_usgs(raw_dir)
            raw_saved = "Yes"
            print(f"Saved raw feed: {path}")
            generated, records = parse_geojson(data)
            print(f"Master catalog: {update_master(args.master, records)} new events added to {args.master}")
        except Exception as exc:         # report failure, never invent data
            sys.exit(f"USGS download failed: {exc}\nTry --input with a saved file.")

    times = np.array([r[1] for r in records], dtype=np.int64)
    mags = np.array([r[2] for r in records], dtype=float)
    in_window = times >= generated - 86_400_000
    w_mags = mags[in_window]
    obs_45 = int((w_mags >= MC - 1e-9).sum())
    obs_50 = int((w_mags >= THRESHOLD - 1e-9).sum())
    max_mag = float(w_mags.max()) if len(w_mags) else None

    # ---- 2. earthquake Monte Carlo
    b, b_se, n_fit = fit_b_value(mags)
    rate = n_fit / WEEK_DAYS
    counts = run_monte_carlo(rate, b, args.sims, args.workers, args.seed)
    expected = float(counts.mean())
    p5, p95 = np.percentile(counts, [5, 95])
    p_ge, p_le = float((counts >= obs_50).mean()), float((counts <= obs_50).mean())
    gen_dt = dt.datetime.fromtimestamp(generated / 1000, dt.timezone.utc)

    print(f"\n== Earthquake Monte Carlo ==")
    print(f"Feed generated:        {gen_dt:%Y-%m-%d %H:%M} UTC")
    print(f"Events in week (M>={MC}): {n_fit}   ->  rate {rate:.2f}/day")
    print(f"Fitted b-value:        {b:.3f} +/- {b_se:.3f}")
    print(f"Observed last 24 h:    {obs_45} events M4.5+, {obs_50} events M5.0+, max M{max_mag}")
    print(f"Simulated M5.0+/day:   mean {expected:.2f}, 5-95% range {p5:.0f}-{p95:.0f}  ({args.sims:,} days)")
    print(f"Observed M5.0+ = {obs_50}: P(sim >= obs) = {p_ge:.3f}, P(sim <= obs) = {p_le:.3f}")
    print("Near 0.5 = typical day; below ~0.05 on either side is unusual (but quakes cluster).")

    # ---- 3. asteroid flyby integrator
    ast = {"au": "", "name": "", "count": "", "run": "No", "err": ""}
    if not args.skip_asteroids:
        try:
            neos = DEMO_NEOS if args.demo else fetch_neos(gen_dt.date())
        except Exception as exc:
            neos = None
            feed_notes.append(f"JPL close-approach fetch failed ({exc})")
            print(f"\nJPL fetch failed: {exc}. Asteroid columns left blank.")
        if neos is not None:
            ast["count"] = len(neos)
            if neos:
                results = run_flybys(neos, args.workers, args.eta)
                closest = min(neos, key=lambda n: n[1])
                ast.update(au=f"{closest[1]:.6f}", name=closest[0], run="Yes",
                           err=f"{max(r['rel_err_q'] for r in results):.1e}")
                print(f"\n== Asteroid flybys ({len(neos)} within {NEO_LIMIT_AU} au, next 7 days) ==")
                print(f"{'object':<12}{'miss (km)':>12}{'v_inf km/s':>12}{'bend (deg)':>12}{'rel err':>10}{'E drift':>10}")
                vinf = {n[0]: n[2] for n in neos}
                for r in sorted(results, key=lambda r: r["q_km"]):
                    print(f"{r['des']:<12}{r['q_km']:>12,.0f}{vinf[r['des']]:>12.2f}"
                          f"{r['deflection_deg']:>12.4f}{r['rel_err_q']:>10.1e}{r['energy_drift']:>10.1e}")
                print("rel err = |integrated closest distance - JPL distance| / JPL distance")
                print("Small values mean your integrator is accurate; lower --eta to tighten it.")
            else:
                ast["run"] = "Yes"
                print("\nNo approaches within the limit in the next 7 days.")

    # ---- 4. CSV row
    row = {
        "Date (UTC)": gen_dt.strftime("%Y-%m-%d"),
        "Raw data saved?": raw_saved,
        "M4.5+ quakes (24 h)": obs_45,
        "M5.0+ quakes (24 h)": obs_50,
        "Max quake mag (24 h)": "" if max_mag is None else f"{max_mag:.1f}",
        "Max Kp": "", "Largest flare class": "", "Greenwich gust (m/s)": "",
        "Closest asteroid (au)": ast["au"],
        "Closest asteroid": ast["name"],
        "NEOs within 0.05 au (7 d)": ast["count"],
        "Feeds failed / stale": "; ".join(feed_notes),
        "Dataset updated?": "Yes",
        "Monte Carlo sim run?": "Yes",
        "Sim run ID / version": f"{VERSION}-seed{args.seed}-n{args.sims}",
        "Fitted b-value": f"{b:.2f}",
        "Sim expected M5.0+ count": f"{expected:.1f}",
        "Observed minus expected (M5.0+)": f"{obs_50 - expected:.1f}",
        "Flyby integrator run?": ast["run"],
        "Integrator max rel. error": ast["err"],
        "Notes": args.notes,
    }
    if append_row(args.csv, row):
        print(f"\nAppended row to {args.csv}")
    print("Blank cells (Kp, flare, gust) come from other feeds. Fill them in or leave blank.")


if __name__ == "__main__":
    main()
