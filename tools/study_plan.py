"""The "Study Plan" tab: every idea in the learning matrix, with a task that proves you know it.

Rebuilt by tools/sync_review_tracker.py. What you type in the yellow cells is kept, matched by ID.
"""

import json
from dataclasses import dataclass
from pathlib import Path

from openpyxl import Workbook
from openpyxl.formatting.rule import CellIsRule
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.worksheet.datavalidation import DataValidation

STUDY = "Study Plan"
LEVELS = (
    "Not started", "Can describe it in my own words", "Can calculate it by hand",
    "Can code it and test it", "Can explain its limits and teach it",
)
DEFAULT_TARGET = 2  # the minimum: describe it and calculate it by hand
REVIEW_DAYS = (3, 14, 30, 90)  # revisit after this many days, for levels 1 to 4
INPUTS = ("level", "target", "evidence", "studied", "last")  # columns F to J
FIRST = 5

BASE = Font(name="Arial", size=10)
HEAD = Font(name="Arial", size=10, bold=True, color="FFFFFF")
HEAD_FILL = PatternFill("solid", fgColor="1F3864")
INPUT_FILL = PatternFill("solid", fgColor="FFF2CC")
FILLS = {"Met target": "C6EFCE", "Review due": "F8CBAD", "Add evidence": "FCE4D6", "Below target": "DDEBF7"}


@dataclass(frozen=True)
class Idea:
    id: str
    domain: str
    name: str
    formula: str
    check: str


def ideas(matrix: Path) -> list[Idea]:
    return [
        Idea(item["id"], group["domain"], item["name"], item["formula"], item["check"])
        for group in json.loads(matrix.read_text(encoding="utf-8"))
        for item in group["items"]
    ]


def entries(wb: Workbook) -> dict[str, dict[str, object]]:
    """What the owner has typed, by idea ID."""
    if STUDY not in wb.sheetnames:
        return {}
    found = {}
    for row in wb[STUDY].iter_rows(min_row=FIRST, max_col=10, values_only=True):
        if row[0]:
            found[row[0]] = dict(zip(INPUTS, row[5:10]))
    return found


def build_study(wb: Workbook, wanted: list[Idea]) -> None:
    kept = entries(wb)
    position = wb.sheetnames.index(STUDY) if STUDY in wb.sheetnames else None
    previous = {}
    if position is not None:
        for row in wb[STUDY].iter_rows(min_row=FIRST, max_col=5, values_only=True):
            if row[0]:
                previous[row[0]] = Idea(*(str(value or "") for value in row))
        del wb[STUDY]
    ws = wb.create_sheet(STUDY, position)
    ws["A1"] = "Study plan: know each idea, not just the code"
    ws["A1"].font = Font(name="Arial", size=13, bold=True)
    ws["A2"] = (
        "Yellow cells are yours. Levels: " + "; ".join(f"{n} = {name}" for n, name in enumerate(LEVELS))
        + f". Minimum target {DEFAULT_TARGET}. Raise a level only after doing the task without help."
    )
    ws["A2"].font = BASE
    names = ["ID", "Field", "Idea", "Formula", "Prove it (without help)", "My level (0-4)", "Target",
             "Evidence: what I did", "What I studied", "Last studied", "Review again", "State"]
    widths = [8, 17, 24, 30, 58, 10, 8, 40, 30, 13, 13, 15]
    for column, (name, width) in enumerate(zip(names, widths), 1):
        cell = ws.cell(4, column, name)
        cell.font, cell.fill = HEAD, HEAD_FILL
        cell.alignment = Alignment(wrap_text=True, vertical="center")
        ws.column_dimensions[cell.column_letter].width = width
    # An idea that left the matrix stays if you had written something about it. (A level of 0 and
    # the target are filled in for you, so on their own they don't count.)
    current = {idea.id for idea in wanted}
    gone = [
        previous[key] for key, values in sorted(kept.items())
        if key not in current and key in previous and any(values[name] not in (None, "", 0) for name in INPUTS if name != "target")
    ]
    for r, idea in enumerate([*wanted, *gone], FIRST):
        mine = kept.get(idea.id, {})
        level, target = mine.get("level"), mine.get("target")
        values = [
            idea.id, idea.domain, idea.name, idea.formula, idea.check,
            0 if level is None else level, DEFAULT_TARGET if target is None else target,
            mine.get("evidence"), mine.get("studied"), mine.get("last"),
            f'=IF(OR(J{r}="",N(F{r})<1,N(F{r})>4),"",J{r}+CHOOSE(F{r},{",".join(map(str, REVIEW_DAYS))}))',
            f'=IF(N(F{r})=0,"Not started",IF(N(F{r})<N(G{r}),"Below target",'
            f'IF(AND(K{r}<>"",N(K{r})<=TODAY()),"Review due",IF(H{r}="","Add evidence","Met target"))))',
        ]
        for column, value in enumerate(values, 1):
            cell = ws.cell(r, column, value)
            cell.font = BASE
            cell.alignment = Alignment(vertical="top", wrap_text=column in (3, 4, 5, 8, 9))
            if 6 <= column <= 10:
                cell.fill = INPUT_FILL
            if column in (10, 11):
                cell.number_format = "yyyy-mm-dd"
    last = FIRST + len(wanted) + len(gone) - 1
    scale = DataValidation(type="whole", operator="between", formula1="0", formula2="4", allow_blank=True)
    scale.showErrorMessage, scale.error = True, "Use a whole number from 0 to 4."
    ws.add_data_validation(scale)
    scale.add(f"F{FIRST}:G{last}")
    for text, colour in FILLS.items():
        ws.conditional_formatting.add(
            f"L{FIRST}:L{last}",
            CellIsRule(operator="equal", formula=[f'"{text}"'], fill=PatternFill("solid", fgColor=colour)),
        )
    ws.auto_filter.ref = f"A4:L{last}"
    ws.freeze_panes = f"D{FIRST}"
    # A small count by field, beside the list.
    for column, (name, width) in enumerate([("Field", 17), ("Ideas", 8), ("At target", 10)], 14):
        cell = ws.cell(4, column, name)
        cell.font, cell.fill = HEAD, HEAD_FILL
        ws.column_dimensions[cell.column_letter].width = width
    domains = list(dict.fromkeys(idea.domain for idea in wanted))
    span = f"${FIRST}:$"
    for r, domain in enumerate(domains, FIRST):
        ws.cell(r, 14, domain)
        ws.cell(r, 15, f"=COUNTIF($B{span}B${last},N{r})")
        ws.cell(r, 16, f'=COUNTIFS($B{span}B${last},N{r},$L{span}L${last},"Met target")'
                       f'+COUNTIFS($B{span}B${last},N{r},$L{span}L${last},"Add evidence")')
    total = FIRST + len(domains)
    ws.cell(total, 14, "All")
    ws.cell(total, 15, f"=SUM(O{FIRST}:O{total - 1})")
    ws.cell(total, 16, f"=SUM(P{FIRST}:P{total - 1})")
    for row in ws.iter_rows(min_row=FIRST, max_row=total, min_col=14, max_col=16):
        for cell in row:
            cell.font = Font(name="Arial", size=10, bold=cell.row == total)


def summary(wb: Workbook, wanted: list[Idea]) -> dict[str, object]:
    """Counts only, for the public progress page. Nothing you wrote is included."""
    mine = entries(wb)
    domains: dict[str, dict[str, object]] = {}
    started = 0
    for idea in wanted:
        row = domains.setdefault(idea.domain, {"domain": idea.domain, "ideas": 0, "atTarget": 0})
        row["ideas"] += 1
        values = mine.get(idea.id, {})
        level, target = values.get("level"), values.get("target")
        level = level if isinstance(level, int) and 0 <= level <= 4 else 0
        target = target if isinstance(target, int) and 1 <= target <= 4 else DEFAULT_TARGET
        started += level > 0
        row["atTarget"] += level >= target
    return {
        "ideas": len(wanted),
        "started": started,
        "atTarget": sum(row["atTarget"] for row in domains.values()),
        "domains": list(domains.values()),
    }
