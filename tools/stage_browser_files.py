"""Copy the files the in-browser Python runner needs into web/py/ so a static host can serve them.

The FastAPI app serves these at /py/<path> (see BROWSER_FILES in api/main.py). A static host such as
Cloudflare Pages has no such route, so the deploy copies them next to the site instead. The list is
read from api/main.py without importing it, so this needs no packages.

    python tools/stage_browser_files.py
"""

import ast
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "web" / "py"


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


if __name__ == "__main__":
    print(f"staged {len(stage())} files into {OUT.relative_to(ROOT)}")
