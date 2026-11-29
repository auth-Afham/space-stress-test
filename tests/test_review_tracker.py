import subprocess
from datetime import date
from pathlib import Path

import pytest
from openpyxl import load_workbook

from tools.sync_review_tracker import DASHBOARD, FILES, LOG, CodeFile, inventory, sync

TODAY = date(2026, 11, 29)


def code_file(path: str, lines: int = 10) -> CodeFile:
    return CodeFile(path=path, kind="Python", total_lines=lines, code_lines=lines, changed=TODAY)


def test_inventory_counts_code_and_skips_ignored_files(tmp_path: Path) -> None:
    subprocess.run(["git", "init", "-q", str(tmp_path)], check=True)
    (tmp_path / ".gitignore").write_text("secret.py\n", encoding="utf-8")
    (tmp_path / "a.py").write_text("x = 1\n\ny = 2\n", encoding="utf-8")
    (tmp_path / "secret.py").write_text("hidden\n", encoding="utf-8")
    (tmp_path / "notes.md").write_text("not code\n", encoding="utf-8")
    subprocess.run(["git", "-C", str(tmp_path), "add", "a.py"], check=True)
    subprocess.run(
        ["git", "-C", str(tmp_path), "-c", "user.name=t", "-c", "user.email=t@example.invalid",
         "commit", "-qm", "a"],
        check=True,
    )
    (tmp_path / "b.js").write_text("let a;\n", encoding="utf-8")
    found = {f.path: f for f in inventory(tmp_path, TODAY)}
    assert set(found) == {"a.py", "b.js"}
    assert (found["a.py"].total_lines, found["a.py"].code_lines) == (3, 2)
    assert found["b.js"].changed == TODAY


def test_sync_keeps_the_log_notes_targets_and_other_tabs(tmp_path: Path) -> None:
    path = tmp_path / "trackers.xlsx"
    sync(path, [code_file("a.py"), code_file("b.py")])
    wb = load_workbook(path)
    wb.create_sheet("Mine")["A1"] = "keep me"
    wb[DASHBOARD]["B5"] = 350
    wb[FILES]["J5"] = "note on a"
    wb[FILES]["J6"] = "note on b"
    wb[LOG]["B6"] = "a.py"
    wb[LOG]["D6"] = 10
    wb.save(path)

    sync(path, [code_file("a.py", 20), code_file("c.py")])  # b.py has gone, c.py is new
    wb = load_workbook(path)
    assert wb.sheetnames[:3] == [DASHBOARD, FILES, LOG]
    assert wb["Mine"]["A1"].value == "keep me"
    assert wb[DASHBOARD]["B5"].value == 350
    assert (wb[LOG]["B6"].value, wb[LOG]["D6"].value) == ("a.py", 10)
    rows = {r[0]: r for r in wb[FILES].iter_rows(min_row=5, values_only=True) if r[0]}
    assert rows["a.py"][3] == 20 and rows["a.py"][9] == "note on a"
    assert rows["b.py"][8] == "Removed" and rows["b.py"][9] == "note on b"
    assert "c.py" in rows


def test_too_many_files_is_reported(tmp_path: Path) -> None:
    with pytest.raises(SystemExit):
        sync(tmp_path / "t.xlsx", [code_file(f"{i}.py") for i in range(600)])
