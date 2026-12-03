# Storm Watch

## Feed

`feed.py` fetches NOAA SWPC solar-wind and Kp data and merges it into `web/data/spaceweather.json`, keeping 7 days. `.github/workflows/spaceweather.yml` runs it about every 6 hours, commits any change and starts the website deploy. Its commits carry `[skip render]` so the API is not redeployed.

```powershell
uv run python -m stormwatch.feed
```

## Forecast

`forecast.py` estimates when a coronal mass ejection would reach Earth with the drag-based model (Vrsnak et al. 2013), from 20 solar radii to 1 AU. An ensemble perturbs the CME speed (10%), the wind speed (50 km/s) and the drag parameter (log-normal, 0.5). These spreads are assumptions.

```powershell
uv run python -m stormwatch.forecast --speed 1000
uv run python -m stormwatch.forecast --speed 1000 --members 400000 --workers 4 --benchmark
```

Example from 3 December 2026 (CME 1000 km/s, NOAA wind 417 km/s): single run 63.2 h; ensemble median 63.1 h, with 80% between 53.3 and 75.6 h.

### Parallel speed: more workers made it slower

400,000 members on an 8-logical-core Windows laptop, one run each:

| Workers | Time | Speedup |
|---|---|---|
| 1 | 1.50 s | 1.00x |
| 2 | 1.77 s | 0.85x |
| 4 | 1.93 s | 0.78x |
| 8 | 2.62 s | 0.57x |

The model has a closed-form solution and numpy already runs it in bulk, so starting processes and copying results costs more than it saves. Parallel processes would pay off only with much more work per member, such as numerical integration.

## Limits

Not validated against real events. It ignores the CME's direction and shape, changes in the wind along the way, and interactions between ejections. Do not use it for decisions.
