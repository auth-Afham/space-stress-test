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

`uv run python -m stormwatch.validate` compares the model with 32 CME shock arrivals at Earth from NASA CCMC's [DONKI](https://ccmc.gsfc.nasa.gov/tools/DONKI/) database (`data/cme_arrivals_2024.csv`). The selection rule was fixed before any results were seen: every 2024 CME with a most-accurate speed of 800 km/s or more that DONKI links to a shock at Earth, taking the fastest where several share a shock. Nothing is fitted to these events (wind 400 km/s, default drag).

| Method | Bias | Mean absolute error | RMSE |
|---|---|---|---|
| Drag model | +1.9 h (late) | 12.4 h | 14.7 h |
| Always guess the average of the other events | 0.0 h | 13.8 h | 16.9 h |
| Constant speed, no drag | -25.7 h (early) | 25.7 h | 29.3 h |

- Drag clearly matters: it halves the error of assuming constant speed.
- The model is only slightly better than guessing the average (12.4 h against 13.8 h), and with 32 events that gap may be chance.
- The ensemble is overconfident: its 80% range held the real arrival in 15 of 32 events (47%).

**Correction (3 December 2026):** the table first held 31 events. The shock list had been fetched only up to 31 December 2024, which missed one late-December CME whose shock arrived in January 2025. The figures above include it.

Possible reasons, not all tested: one fixed wind speed for every event, no use of the CME's direction or width, and shocks that outrun the ejecta the model describes. DONKI's links between a CME and a shock are analysts' judgements.

## Test plan: measured wind, on 2023 (written before any 2023 data was fetched)

- **Events:** every 2023 CME that meets the 2024 selection rule, unchanged.
- **Measured wind:** the mean hourly solar-wind speed in NASA's OMNI dataset over the 24 hours before the CME passed 21.5 solar radii. It uses only what was known at launch. An event with fewer than 12 valid hours is reported and left out of every method.
- **Nothing tuned:** the drag parameter and the assumed spreads stay as they are.
- **Main comparison:** mean absolute error on 2023 of the model with measured wind, against the model with a fixed 400 km/s wind, and against always guessing the 2024 average travel time.
- **Also reported:** bias, RMSE, how often the 80% range held the arrival, a bootstrap interval for the error differences, and 2024 re-run with measured wind.
- **Whatever the result, it is published here.**

## Result of that test

`uv run python -m stormwatch.validate`. One 2023 event had only 4 valid wind hours and was left out, leaving 23.

| Mean absolute error (bias) | 2023, planned test | 2024, for comparison |
|---|---|---|
| Model with measured wind | 10.6 h (+5.3) | 13.2 h (+0.7) |
| Model with fixed 400 km/s | 8.9 h (+5.5) | 12.4 h (+1.9) |
| Guess the other year's average | 8.3 h (+4.9) | 13.7 h (-5.8) |
| Arrivals inside the 80% range, measured / fixed wind | 14 / 13 of 23 | 15 / 15 of 32 |

- **Measured wind did not help.** On 2023 the error was 1.7 h larger than with the fixed wind (95% bootstrap interval of the gain: -4.0 to +0.7 h). On 2024 it was also larger, by 0.8 h.
- **On 2023 the model lost to guessing the 2024 average**, by 2.3 h (gain interval -4.9 to +0.4 h).
- All the intervals include zero, so these samples cannot separate the methods. There is no evidence that the model beats a simple average.
- The range is still too narrow: it held about 60% of 2023 arrivals, not 80%.

A possible reason, not tested: wind measured near Earth before a launch is not the wind the CME meets on the way, especially when earlier eruptions have disturbed it. Wind data: NASA OMNI hourly files, added with `add_wind.py`.

## Limits

Only checked as above, with large errors. It ignores the CME's direction and shape, changes in the wind along the way, and interactions between ejections. Do not use it for decisions.
