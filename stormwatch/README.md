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

## Web page

The [Storm forecast page](https://space-stress-test.pages.dev/stormforecast.html) runs the same model in the browser (`web/assets/storm-model.js`; a test compares it with the Python) and shows the results below. After changing the model or the events, run `uv run python -m stormwatch.validate --write`.

## Checked against 2024 events

`uv run python -m stormwatch.validate` compares the model with 31 CME shock arrivals at Earth from NASA CCMC's [DONKI](https://ccmc.gsfc.nasa.gov/tools/DONKI/) database (`data/cme_arrivals_2024.csv`). The selection rule was fixed before any results were seen: every 2024 CME with a most-accurate speed of 800 km/s or more that DONKI links to a shock at Earth, taking the fastest where several share a shock. Nothing is fitted to these events (wind 400 km/s, default drag).

| Method | Bias | Mean absolute error | RMSE |
|---|---|---|---|
| Drag model | +2.6 h (late) | 12.2 h | 14.6 h |
| Always guess the average of the other events | 0.0 h | 13.4 h | 16.6 h |
| Constant speed, no drag | -25.1 h (early) | 25.1 h | 28.7 h |

- Drag clearly matters: it halves the error of assuming constant speed.
- The model is only slightly better than guessing the average (12.2 h against 13.4 h), and with 31 events that gap may be chance.
- The ensemble is overconfident: its 80% range held the real arrival in 15 of 31 events (48%).

Possible reasons, not tested: one fixed wind speed for every event, no use of the CME's direction or width, and shocks that outrun the ejecta the model describes. DONKI's links between a CME and a shock are analysts' judgements.

## Test plan: measured wind, on 2023 (written before any 2023 data was fetched)

- **Events:** every 2023 CME that meets the 2024 selection rule, unchanged.
- **Measured wind:** the mean hourly solar-wind speed in NASA's OMNI dataset over the 24 hours before the CME passed 21.5 solar radii. It uses only what was known at launch. An event with fewer than 12 valid hours is reported and left out of every method.
- **Nothing tuned:** the drag parameter and the assumed spreads stay as they are.
- **Main comparison:** mean absolute error on 2023 of the model with measured wind, against the model with a fixed 400 km/s wind, and against always guessing the 2024 average travel time.
- **Also reported:** bias, RMSE, how often the 80% range held the arrival, a bootstrap interval for the error differences, and 2024 re-run with measured wind.
- **Whatever the result, it is published here.**

## Limits

Only checked as above, with large errors. It ignores the CME's direction and shape, changes in the wind along the way, and interactions between ejections. Do not use it for decisions.
