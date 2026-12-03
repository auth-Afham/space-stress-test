import json
import subprocess

import numpy as np
import pytest
from test_scripts import NODE

from stormwatch import forecast, validate

MODEL = (validate.WEB_JSON.parents[1] / "assets" / "storm-model.js").resolve()


def run_js(code: str):
    script = f'import * as m from "{MODEL.as_uri()}";\n{code}'
    done = subprocess.run([str(NODE), "--input-type=module", "-e", script], capture_output=True, check=True, text=True)
    return json.loads(done.stdout)


@pytest.mark.parametrize("speed,wind", [(1500, 400), (1000, 417), (350, 450)])
def test_browser_model_matches_python(speed, wind):
    seconds, final = run_js(
        f"const t = m.transitTime({speed}, {wind}, m.GAMMA_PER_KM);"
        f"console.log(JSON.stringify([t, m.speedAt(t, {speed}, {wind}, m.GAMMA_PER_KM)]))"
    )
    expected = float(forecast.transit_time(speed, wind, forecast.GAMMA_PER_KM))
    assert seconds == pytest.approx(expected, rel=1e-9)
    assert final == pytest.approx(float(forecast.speed_at(expected, speed, wind, forecast.GAMMA_PER_KM)), rel=1e-9)


def test_browser_ensemble_is_close_to_python():
    got = run_js("console.log(JSON.stringify(m.ensemble(1000, 400, m.GAMMA_PER_KM, {members: 20000})))")
    hours, _ = forecast.ensemble(1000, 400, members=20000)
    low, middle, high = np.percentile(hours, [10, 50, 90])
    assert (got["low"], got["median"], got["high"]) == pytest.approx((low, middle, high), rel=0.02)


def test_published_results_match_the_validation():
    assert json.loads(validate.WEB_JSON.read_text(encoding="utf-8")) == validate.web_payload()
