"""Every browser script must at least parse."""

import subprocess
from pathlib import Path

import nodejs_wheel
import pytest

ASSETS = Path(__file__).parents[1] / "web" / "assets"

def _find_node() -> Path:
    """The node program itself. Matching on the name alone can hit a folder such as share/doc/node."""
    root = Path(nodejs_wheel.__file__).parent
    for name in ("node.exe", "node"):
        for candidate in sorted(root.rglob(name)):
            if candidate.is_file():
                return candidate
    raise FileNotFoundError("node was not found inside nodejs_wheel")


NODE = _find_node()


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
