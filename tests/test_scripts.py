"""Every browser script must at least parse."""

import subprocess
from pathlib import Path

import nodejs_wheel
import pytest

ASSETS = Path(__file__).parents[1] / "web" / "assets"
NODE = next(Path(nodejs_wheel.__file__).parent.rglob("node.exe"), None) or next(
    Path(nodejs_wheel.__file__).parent.rglob("node")
)


@pytest.mark.parametrize("script", sorted(ASSETS.rglob("*.js")), ids=lambda path: path.name)
def test_script_parses(script: Path) -> None:
    # The worker is a classic script; everything else is an ES module.
    kind = [] if script.name == "runner.worker.js" else ["--input-type=module"]
    result = subprocess.run(
        [str(NODE), *kind, "--check"],
        input=script.read_bytes(),
        capture_output=True,
        check=False,
    )
    assert result.returncode == 0, result.stderr.decode(errors="replace")[:600]
