# HPC practice: earthquakes and asteroid flybys

`quake_montecarlo.py` is a small, tested exercise in parallel scientific computing on real public data. Run it from this folder; `--demo` works offline.

1. **Earthquake Monte Carlo.** Fits the Gutenberg-Richter law (the b-value) to the USGS M4.5+ weekly catalogue, simulates many synthetic days, and compares the expected M5.0+ count with what happened.
2. **Asteroid flyby integrator.** For each NASA/JPL close approach, integrates an Earth-only two-body flyby with RK4 and an adaptive step. It checks the result against the exact analytic orbit (miss-distance error and energy drift) and reports how much Earth bends each path.
3. **Parallel parsing.** Parses saved USGS feeds across several cores and builds a de-duplicated catalogue.

```powershell
uv run python hpc/quake_montecarlo.py --demo --workers 2
uv run python hpc/quake_montecarlo.py --bench-parse --raw-dir hpc/data/raw_feeds --workers 4
uv run pytest tests/test_hpc.py
```

## Measured speedup (8-logical-core Windows laptop, one run each)

| Task | 1 worker | 4 workers | Speedup |
|---|---|---|---|
| Monte Carlo, 4,000,000 synthetic days | 2.54 s | 1.62 s | 1.56x |
| Parsing 2 feeds x 50 repeats | 0.225 s | 0.955 s | 0.24x (slower) |

The Monte Carlo speedup is modest and levels off: 2 workers gave 1.24x and 8 gave 1.41x. Parsing is slower in parallel because the files are small, so starting processes and copying data costs more than the work saved. This is a laptop practice run on `multiprocessing`, not a cluster result. Numbers will vary by machine.

## Limits

- The quake model assumes magnitudes binned to 0.1, completeness above M4.5, and a constant Poisson rate. Real quakes cluster, so a mild excess is normal.
- The flyby uses Earth-only gravity from JPL's miss distance and speed. It checks that this integrator is accurate; it does not independently confirm JPL's N-body solution.

Data: USGS earthquake feeds and NASA/JPL close-approach data, both public. The sample feeds in `data/raw_feeds/` are from 16 and 17 November 2026.
