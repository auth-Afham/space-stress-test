"""Copy the files the in-browser Python runner needs into web/py/ so a static host can serve them.

The FastAPI app serves these at /py/<path> (see BROWSER_FILES in api/main.py). A static host such as
Cloudflare Pages has no such route, so the deploy copies them next to the site instead. The list is
read from api/main.py without importing it, so this needs no packages.

    python tools/stage_browser_files.py
"""

import ast
import hashlib
import json
import shutil
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "web" / "py"

# Pyodide is self-hosted so the browser fetches it from the same fast, cached site instead of a
# third-party CDN. Keep the version in step with PYODIDE_VERSION in web/assets/runner.worker.js.
PYODIDE_VERSION = "0.27.7"
PYODIDE_SOURCE = f"https://cdn.jsdelivr.net/pyodide/v{PYODIDE_VERSION}/full/"
PYODIDE_OUT = ROOT / "web" / "pyodide" / PYODIDE_VERSION
PYODIDE_CORE = ["pyodide.js", "pyodide.asm.js", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"]
PYODIDE_PACKAGES = ["pyyaml"]


def browser_files() -> set[str]:
    tree = ast.parse((ROOT / "api" / "main.py").read_text(encoding="utf-8"))
    for node in ast.walk(tree):
        if isinstance(node, ast.Assign) and any(getattr(t, "id", "") == "BROWSER_FILES" for t in node.targets):
            return set(ast.literal_eval(node.value))
    raise SystemExit("BROWSER_FILES not found in api/main.py")


def stage() -> list[str]:
    if OUT.exists():
        shutil.rmtree(OUT)
    files = sorted(browser_files())
    for name in files:
        target = OUT / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / name, target)
    return files


def _download(name: str) -> bytes:
    with urllib.request.urlopen(PYODIDE_SOURCE + name, timeout=120) as response:
        return response.read()


def stage_pyodide() -> list[str]:
    """Download the Pyodide runtime and the packages the solvers import into web/pyodide/<version>/."""
    if PYODIDE_OUT.exists():
        shutil.rmtree(PYODIDE_OUT)
    PYODIDE_OUT.mkdir(parents=True)
    lock = json.loads(_download("pyodide-lock.json"))["packages"]
    wanted = [(name, None) for name in PYODIDE_CORE]
    for package in PYODIDE_PACKAGES:
        wanted.append((lock[package]["file_name"], lock[package]["sha256"]))
    for name, sha256 in wanted:
        data = _download(name)
        if sha256 and hashlib.sha256(data).hexdigest() != sha256:
            raise SystemExit(f"checksum mismatch for {name}")
        (PYODIDE_OUT / name).write_bytes(data)
    return [name for name, _ in wanted]


if __name__ == "__main__":
    print(f"staged {len(stage())} files into {OUT.relative_to(ROOT)}")
    if "--pyodide" in sys.argv:
        print(f"staged {len(stage_pyodide())} Pyodide files into {PYODIDE_OUT.relative_to(ROOT)}")
