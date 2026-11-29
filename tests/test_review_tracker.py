import subprocess
import json
from datetime import date, timedelta
from pathlib import Path

import pytest
from openpyxl import load_workbook

from tools.study_plan import STUDY, Idea, ideas
from tools.sync_review_tracker import DASHBOARD, FILES, LOG, MATRIX, CodeFile, export_progress, inventory, sync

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
    assert wb.sheetnames[:4] == [DASHBOARD, FILES, LOG, STUDY]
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


def idea(identifier: str, name: str = "Idea", domain: str = "Field") -> Idea:
    return Idea(identifier, domain, name, "a = b", "Do it by hand.")


def study_rows(path: Path) -> dict[str, tuple]:
    return {r[0]: r for r in load_workbook(path)[STUDY].iter_rows(min_row=5, max_col=12, values_only=True) if r[0]}


def test_every_matrix_idea_has_a_task() -> None:
    found = ideas(MATRIX)
    assert len(found) >= 26 and all(item.check for item in found)


def test_study_entries_survive_a_changed_matrix(tmp_path: Path) -> None:
    path = tmp_path / "t.xlsx"
    sync(path, [code_file("a.py")], [idea("A-1"), idea("B-1"), idea("C-1")])
    wb = load_workbook(path)
    assert (wb[STUDY]["F5"].value, wb[STUDY]["G5"].value) == (0, 2)
    wb[STUDY]["F6"], wb[STUDY]["H6"] = 3, "wrote a test"  # B-1
    wb.save(path)

    sync(path, [code_file("a.py")], [idea("A-1", "Renamed"), idea("D-1")])  # B-1 and C-1 have gone
    rows = study_rows(path)
    assert rows["A-1"][2] == "Renamed"
    assert (rows["B-1"][5], rows["B-1"][7]) == (3, "wrote a test")  # kept because you wrote in it
    assert "C-1" not in rows and rows["D-1"][5] == 0


def test_progress_export_counts_valid_reading_and_hides_notes(tmp_path: Path) -> None:
    path, target = tmp_path / "t.xlsx", tmp_path / "progress.json"
    files, wanted = [code_file("a.py", 10), code_file("b.py", 10)], [idea("A-1"), idea("B-1")]
    sync(path, files, wanted)
    wb = load_workbook(path)
    yesterday = TODAY - timedelta(days=1)
    entries = [
        (yesterday, "a.py", 1, 6, "SECRET FINDING"),
        (TODAY, "a.py", 5, 10, None),  # overlaps: covered once, read twice
        (TODAY, "b.py", 1, 99, None),  # past the end of the file
        (TODAY, "b.py", 8, 2, None),  # backwards
        (TODAY + timedelta(days=1), "b.py", 1, 2, None),  # in the future
    ]
    for r, (day, name, first, last, found) in enumerate(entries, 6):
        for column, value in zip("ABCDG", [day, name, first, last, found]):
            wb[LOG][f"{column}{r}"] = value
    wb[STUDY]["F5"], wb[STUDY]["H5"] = 2, "SECRET EVIDENCE"
    wb[STUDY]["F6"] = 1
    wb.save(path)

    data = export_progress(path, target, files, wanted, TODAY)
    assert data["reading"] == {
        "entries": 2, "linesRead": 12, "linesCovered": 10, "filesRead": 1, "codeFiles": 2, "codeLines": 20,
        "streak": 2, "days": {yesterday.isoformat(): 6, TODAY.isoformat(): 6},
    }
    assert (data["study"]["started"], data["study"]["atTarget"]) == (2, 1)
    assert json.loads(target.read_text(encoding="utf-8")) == data
    assert "SECRET" not in target.read_text(encoding="utf-8")


def test_published_progress_has_the_expected_shape() -> None:
    data = json.loads((Path(__file__).parents[1] / "web" / "data" / "progress.json").read_text(encoding="utf-8"))
    assert set(data) == {"updated", "reading", "study"}
    assert data["study"]["ideas"] == len(ideas(MATRIX))

