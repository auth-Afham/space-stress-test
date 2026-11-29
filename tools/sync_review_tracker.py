"""Code reading tracker in the private workbook.

    uv run python tools/sync_review_tracker.py

Refreshes the file list and line counts. Your reading log, file notes, study levels and targets
are kept. Close the workbook in Excel first. A copy of the previous version is saved next to it.

Tabs written: "Code Dashboard" and "Code Files" (rebuilt every run), "Reading Log" (created
once, then never rewritten), "Study Plan" (rebuilt, keeping your yellow cells).

Also writes web/data/progress.json for the site's Progress page: counts only, never your notes.
"""

import json
import shutil
import subprocess
import sys
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from pathlib import Path

from openpyxl import Workbook, load_workbook
from openpyxl.chart import BarChart, Reference
from openpyxl.chart.axis import DateAxis
from openpyxl.formatting.rule import CellIsRule, FormulaRule
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.worksheet.worksheet import Worksheet

try:
    from tools.study_plan import STUDY, Idea, build_study, ideas, summary
except ModuleNotFoundError:  # run as a script: this folder is on the path, the project root isn't
    from study_plan import STUDY, Idea, build_study, ideas, summary

ROOT = Path(__file__).resolve().parent.parent
WORKBOOK = ROOT / "private" / "trackers.xlsx"
MATRIX = ROOT / "web" / "data" / "matrix.json"
PROGRESS = "web/data/progress.json"  # written by this tool, so not counted as code to read
DASHBOARD, FILES, LOG = "Code Dashboard", "Code Files", "Reading Log"
CODE_TYPES = {
    ".py": "Python", ".js": "JavaScript", ".css": "CSS", ".html": "HTML",
    ".json": "JSON", ".yaml": "YAML", ".toml": "TOML",
}
FILE_ROWS = 500  # rows covered by formulas and dropdowns
LOG_ROWS = 600
HISTORY_DAYS = 90
DEFAULT_GOAL = 200  # lines a day: a starting suggestion
DEFAULT_PACE = 500  # lines an hour: above this, careful review is unlikely

BASE = Font(name="Arial", size=10)
BOLD = Font(name="Arial", size=10, bold=True)
HEAD = Font(name="Arial", size=10, bold=True, color="FFFFFF")
TITLE = Font(name="Arial", size=13, bold=True)
HEAD_FILL = PatternFill("solid", fgColor="1F3864")
INPUT_FILL = PatternFill("solid", fgColor="FFF2CC")
WARN_FILL = PatternFill("solid", fgColor="F8CBAD")
GOOD_FILL = PatternFill("solid", fgColor="C6EFCE")


@dataclass(frozen=True)
class CodeFile:
    path: str
    kind: str
    total_lines: int
    code_lines: int
    changed: date


def git(root: Path, *arguments: str) -> str:
    return subprocess.run(
        ["git", "-C", str(root), *arguments], capture_output=True, text=True, encoding="utf-8", check=True
    ).stdout


def inventory(root: Path, today: date) -> list[CodeFile]:
    """Code files git tracks or would track, with line counts and the date each last changed."""
    listed = git(root, "ls-files", "-z", "--cached", "--others", "--exclude-standard").split("\0")
    edited = set(git(root, "diff", "--name-only", "-z", "HEAD").split("\0"))
    edited |= set(git(root, "ls-files", "-z", "--others", "--exclude-standard").split("\0"))
    files = []
    for name in sorted(set(listed)):
        path = root / name
        kind = CODE_TYPES.get(path.suffix) or ("Makefile" if path.name == "Makefile" else None)
        if not name or name == PROGRESS or kind is None or not path.is_file():
            continue
        lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
        committed = "" if name in edited else git(root, "log", "-1", "--format=%cs", "--", name).strip()
        files.append(
            CodeFile(
                path=name,
                kind=kind,
                total_lines=len(lines),
                code_lines=sum(1 for line in lines if line.strip()),
                changed=date.fromisoformat(committed) if committed else today,
            )
        )
    return files


def header(ws: Worksheet, title: str, legend: str, names: list[str], widths: list[int], row: int = 4) -> None:
    ws["A1"], ws["A2"] = title, legend
    ws["A1"].font, ws["A2"].font = TITLE, BASE
    for column, (name, width) in enumerate(zip(names, widths), 1):
        cell = ws.cell(row, column, name)
        cell.font, cell.fill = HEAD, HEAD_FILL
        cell.alignment = Alignment(wrap_text=True, vertical="center")
        ws.column_dimensions[cell.column_letter].width = width


def put(ws: Worksheet, reference: str, value: object, number_format: str | None = None, fill: bool = False) -> None:
    cell = ws[reference]
    cell.value, cell.font = value, BASE
    cell.alignment = Alignment(vertical="top")
    if number_format:
        cell.number_format = number_format
    if fill:
        cell.fill = INPUT_FILL


def log_range(column: str) -> str:
    return f"'{LOG}'!${column}$5:${column}${LOG_ROWS}"


def build_log(wb: Workbook) -> None:
    ws = wb.create_sheet(LOG)
    header(
        ws,
        "Reading log",
        "One row per sitting, in the yellow cells. Row 5 is an example (file EXAMPLE) and is not counted; overwrite it.",
        ["Date", "File", "From line", "To line", "Pass", "Minutes", "What I found", "Questions to follow up",
         "Lines", "Lines per hour", "Check", "Counts as new"],
        [12, 38, 10, 10, 12, 9, 40, 34, 8, 10, 34, 10],
    )
    for r in range(5, LOG_ROWS + 1):
        for column in "ABCDEFGH":
            put(ws, f"{column}{r}", None, "yyyy-mm-dd" if column == "A" else None, fill=True)
        filled = f'COUNT(C{r}:D{r})=2'
        put(ws, f"I{r}", f'=IF({filled},MAX(0,D{r}-C{r}+1),"")')
        put(ws, f"J{r}", f'=IF(AND({filled},N(F{r})>0),ROUND(I{r}/(F{r}/60),0),"")', "#,##0")
        overlap = (
            "FALSE" if r == 5 else
            f'COUNTIFS($B$4:B{r - 1},B{r},$E$4:E{r - 1},"First read",$C$4:C{r - 1},"<="&D{r},$D$4:D{r - 1},">="&C{r})>0'
        )
        past_end = (
            f"IFERROR(D{r}>INDEX('{FILES}'!$D$5:$D${FILE_ROWS},MATCH(B{r},'{FILES}'!$A$5:$A${FILE_ROWS},0)),FALSE)"
        )
        put(
            ws,
            f"K{r}",
            f'=IF(COUNTA(A{r}:F{r})=0,"",IF(OR(A{r}="",B{r}="",NOT({filled})),"Fill in date, file and lines",'
            f'IF(OR(C{r}<1,D{r}<C{r}),"Check the line numbers",IF({past_end},"Past the end of the file",'
            f'IF(AND(E{r}="First read",{overlap}),"Overlaps earlier first read: use Re-read",'
            f"IF(N(J{r})>'{DASHBOARD}'!$B$6,\"Too fast to review carefully\",\"OK\"))))))",
        )
        put(ws, f"L{r}", f'=IF(AND(E{r}="First read",OR(K{r}="OK",K{r}="Too fast to review carefully")),I{r},0)')
    for column, value in zip("ABCDEFG", [date.today(), "EXAMPLE", 1, 120, "First read", 20, "Example entry"]):
        ws[f"{column}5"].value = value
    files = DataValidation(type="list", formula1=f"'{FILES}'!$A$5:$A${FILE_ROWS}", allow_blank=True)
    files.showErrorMessage = False  # keep older entries for files that were since removed
    passes = DataValidation(type="list", formula1='"First read,Re-read"', allow_blank=True)
    passes.showErrorMessage = True
    for rule, ref in [(files, f"B5:B{LOG_ROWS}"), (passes, f"E5:E{LOG_ROWS}")]:
        ws.add_data_validation(rule)
        rule.add(ref)
    ws.conditional_formatting.add(
        f"K5:K{LOG_ROWS}", FormulaRule(formula=['AND($K5<>"",$K5<>"OK")'], fill=WARN_FILL)
    )
    ws.freeze_panes = "C5"


def build_files(wb: Workbook, files: list[CodeFile], notes: dict[str, object]) -> None:
    ws = wb.create_sheet(FILES)
    header(
        ws,
        "Code files",
        "Refreshed by tools/sync_review_tracker.py. Only the yellow Notes column is yours to edit.",
        ["File", "Type", "Last changed", "Lines", "Non-blank lines", "Lines read", "Coverage", "Last read",
         "State", "Notes"],
        [44, 12, 13, 9, 10, 10, 10, 13, 24, 44],
    )
    # Files with notes that no longer exist stay listed, so nothing you wrote is lost.
    removed = sorted(path for path, note in notes.items() if note and path not in {f.path for f in files})
    rows: list[CodeFile | str] = [*files, *removed]
    if len(rows) > FILE_ROWS - 4:
        raise SystemExit(f"More than {FILE_ROWS - 4} files; raise FILE_ROWS")
    for r, item in enumerate(rows, 5):
        exists = isinstance(item, CodeFile)
        path = item.path if exists else item
        put(ws, f"A{r}", path)
        put(ws, f"B{r}", item.kind if exists else "")
        put(ws, f"C{r}", item.changed if exists else None, "yyyy-mm-dd")
        put(ws, f"D{r}", item.total_lines if exists else 0, "#,##0")
        put(ws, f"E{r}", item.code_lines if exists else 0, "#,##0")
        put(ws, f"F{r}", f"=MIN(D{r},SUMIFS({log_range('L')},{log_range('B')},A{r}))", "#,##0")
        put(ws, f"G{r}", f"=IF(D{r}=0,0,F{r}/D{r})", "0%")
        put(
            ws,
            f"H{r}",
            f'=IF(COUNTIFS({log_range("B")},A{r},{log_range("A")},">0")=0,"",'
            f"_xlfn.MAXIFS({log_range('A')},{log_range('B')},A{r}))",
            "yyyy-mm-dd",
        )
        state = (
            f'=IF(H{r}="","Not started",IF(C{r}>H{r},"Changed since last read",'
            f'IF(F{r}>=D{r},"Read","In progress")))'
        )
        put(ws, f"I{r}", state if exists else "Removed")
        put(ws, f"J{r}", notes.get(path), fill=True)
    last = 4 + len(rows)
    ws.auto_filter.ref = f"A4:J{last}"
    ws.freeze_panes = "B5"
    for text, fill in [("Read", GOOD_FILL), ("Changed since last read", WARN_FILL)]:
        ws.conditional_formatting.add(f"I5:I{last}", CellIsRule(operator="equal", formula=[f'"{text}"'], fill=fill))


def build_dashboard(wb: Workbook, goal: object, pace: object) -> None:
    ws = wb.create_sheet(DASHBOARD)
    ws["A1"], ws["A2"] = "Code reading dashboard", (
        "Edit the two yellow targets. Everything else is calculated from the Reading Log."
    )
    ws["A1"].font, ws["A2"].font = TITLE, BASE
    ws.column_dimensions["A"].width = 34
    for column in "BCD":
        ws.column_dimensions[column].width = 14

    counted = f'{log_range("B")},"<>EXAMPLE",{log_range("B")},"<>"'

    def since(days: int) -> str:
        return (
            f'=SUMIFS({log_range("I")},{counted},{log_range("A")},">="&(TODAY()-{days - 1}),'
            f'{log_range("A")},"<="&TODAY())'
        )

    first, final = 25, 24 + HISTORY_DAYS
    rows = [
        (5, "Daily goal (lines)", goal, "#,##0"),
        (6, "Careful pace limit (lines per hour)", pace, "#,##0"),
        (8, "Lines read today", since(1), "#,##0"),
        (9, "Today's goal reached", '=IF(B8>=B5,"Yes",TEXT(B5-B8,"#,##0")&" lines to go")', None),
        (10, "Lines read, last 7 days", since(7), "#,##0"),
        (11, "Lines read, last 30 days", since(30), "#,##0"),
        (12, "Lines read, all time (including re-reads)", f"=SUMIFS({log_range('I')},{counted})", "#,##0"),
        (13, "Current streak (days)", f"=IF(B{first}>0,D{first},D{first + 1})", "#,##0"),
        (15, "Code lines in the project", f"=SUM('{FILES}'!$D$5:$D${FILE_ROWS})", "#,##0"),
        (16, "Lines covered by first reads", f"=SUM('{FILES}'!$F$5:$F${FILE_ROWS})", "#,##0"),
        (17, "Project coverage", "=IF(B15=0,0,B16/B15)", "0.0%"),
        (18, "Files fully read", f"=COUNTIF('{FILES}'!$I$5:$I${FILE_ROWS},\"Read\")", "#,##0"),
        (19, "Files changed since you read them",
         f"=COUNTIF('{FILES}'!$I$5:$I${FILE_ROWS},\"Changed since last read\")", "#,##0"),
        (20, "Log rows that need attention",
         f'=COUNTIFS({log_range("K")},"?*",{log_range("K")},"<>OK")', "#,##0"),
    ]
    for r, name, value, number_format in rows:
        put(ws, f"A{r}", name)
        put(ws, f"B{r}", value, number_format, fill=r in (5, 6))
    put(ws, "A21", "Pace guide: SmartBear's Cisco study suggests 200 to 400 lines per sitting, under 500 an hour.")
    ws["A21"].font = Font(name="Arial", size=9, italic=True)
    ws["A22"] = "smartbear.com/learn/code-review/best-practices-for-peer-code-review/"
    ws["A22"].font = Font(name="Arial", size=9, italic=True)

    for column, name in enumerate(["Day", "Lines", "Minutes", "Streak"], 1):
        cell = ws.cell(24, column, name)
        cell.font, cell.fill = HEAD, HEAD_FILL
    for r in range(first, final + 1):
        put(ws, f"A{r}", f"=TODAY()-{r - first}", "yyyy-mm-dd")
        for column, source in (("B", "I"), ("C", "F")):
            put(ws, f"{column}{r}", f"=SUMIFS({log_range(source)},{counted},{log_range('A')},A{r})", "#,##0")
        put(ws, f"D{r}", f"=IF(B{r}>0,1,0)" if r == final else f"=IF(B{r}>0,D{r + 1}+1,0)")
    ws.conditional_formatting.add(
        f"B{first}:B{final}", FormulaRule(formula=[f"AND(B{first}>0,B{first}>=$B$5)"], fill=GOOD_FILL)
    )

    chart = BarChart()
    chart.title, chart.y_axis.title = "Lines read, last 30 days", "Lines"
    chart.add_data(Reference(ws, min_col=2, min_row=24, max_row=first + 29), titles_from_data=True)
    dates = DateAxis(crossAx=100)
    dates.number_format, dates.majorTimeUnit = "dd mmm", "days"
    chart.x_axis = dates
    chart.y_axis.crossAx = 500
    chart.set_categories(Reference(ws, min_col=1, min_row=first, max_row=first + 29))
    chart.legend = None
    chart.varyColors = False
    chart.series[0].graphicalProperties.solidFill = "1F3864"
    chart.roundedCorners = False
    chart.title.overlay = False
    chart.y_axis.title.overlay = False
    chart.x_axis.delete = chart.y_axis.delete = False
    chart.width, chart.height = 22, 9
    ws.add_chart(chart, "F4")


def existing_inputs(wb: Workbook) -> tuple[dict[str, object], object, object]:
    notes = {}
    if FILES in wb.sheetnames:
        for row in wb[FILES].iter_rows(min_row=5, values_only=True):
            if row and row[0]:
                notes[row[0]] = row[9] if len(row) > 9 else None
    goal, pace = DEFAULT_GOAL, DEFAULT_PACE
    if DASHBOARD in wb.sheetnames:
        goal, pace = wb[DASHBOARD]["B5"].value or goal, wb[DASHBOARD]["B6"].value or pace
    return notes, goal, pace


def reading_progress(wb: Workbook, files: list[CodeFile], today: date) -> dict[str, object]:
    """What the Reading Log shows, as counts. Rows the log flags as invalid are left out."""
    lengths = {item.path: item.total_lines for item in files}
    days: dict[str, int] = {}
    covered: dict[str, set[int]] = {}
    count = 0
    for row in wb[LOG].iter_rows(min_row=5, max_col=4, values_only=True):
        day, name, first, last = row
        day = day.date() if isinstance(day, datetime) else day
        if not isinstance(day, date) or day > today or name in (None, "", "EXAMPLE"):
            continue
        if not (isinstance(first, int) and isinstance(last, int) and 1 <= first <= last):
            continue
        if name in lengths and last > lengths[name]:
            continue
        count += 1
        days[day.isoformat()] = days.get(day.isoformat(), 0) + last - first + 1
        if name in lengths:
            covered.setdefault(name, set()).update(range(first, last + 1))
    day = today if today.isoformat() in days else today - timedelta(days=1)
    streak = 0
    while day.isoformat() in days:
        streak += 1
        day -= timedelta(days=1)
    return {
        "entries": count,
        "linesRead": sum(days.values()),
        "linesCovered": sum(len(lines) for lines in covered.values()),
        "filesRead": sum(len(lines) == lengths[name] for name, lines in covered.items()),
        "codeFiles": len(files),
        "codeLines": sum(lengths.values()),
        "streak": streak,
        "days": dict(sorted(days.items())),
    }


def export_progress(workbook: Path, target: Path, files: list[CodeFile], wanted: list[Idea], today: date) -> dict:
    wb = load_workbook(workbook)
    data = {"updated": today.isoformat(), "reading": reading_progress(wb, files, today), "study": summary(wb, wanted)}
    target.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8", newline="\n")
    return data


def sync(workbook: Path, files: list[CodeFile], wanted: list[Idea] | None = None) -> None:
    if workbook.exists():
        wb = load_workbook(workbook)
    else:
        wb = Workbook()
        wb.active.title = DASHBOARD
    notes, goal, pace = existing_inputs(wb)
    for name in (DASHBOARD, FILES):
        if name in wb.sheetnames:
            del wb[name]
    if LOG not in wb.sheetnames:
        build_log(wb)
    build_files(wb, files, notes)
    build_dashboard(wb, goal, pace)
    build_study(wb, ideas(MATRIX) if wanted is None else wanted)
    # Put the three reading tabs first.
    for position, name in enumerate([DASHBOARD, FILES, LOG, STUDY]):
        wb.move_sheet(name, position - wb.sheetnames.index(name))
    wb.active = 0
    for ws in wb.worksheets:
        ws.sheet_view.tabSelected = ws.title == DASHBOARD
    workbook.parent.mkdir(parents=True, exist_ok=True)
    wb.save(workbook)


def main() -> int:
    today = date.today()
    wanted = ideas(MATRIX)
    files = inventory(ROOT, today)
    if WORKBOOK.exists():
        shutil.copyfile(WORKBOOK, WORKBOOK.with_name(f"{WORKBOOK.stem}.backup{WORKBOOK.suffix}"))
    try:
        sync(WORKBOOK, files, wanted)
    except PermissionError:
        print(f"Close {WORKBOOK.name} in Excel, then run this again.", file=sys.stderr)
        return 1
    data = export_progress(WORKBOOK, ROOT / PROGRESS, files, wanted, today)
    print(f"{len(files)} files, {sum(f.total_lines for f in files):,} lines listed in {WORKBOOK}")
    print(f"Progress page: {data['reading']['linesRead']:,} lines read, "
          f"{data['study']['atTarget']} of {data['study']['ideas']} ideas at target")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
