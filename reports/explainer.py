"""Answers questions about a report using only its contents. No language model involved."""

import re
from collections.abc import Callable

from reports.schema import Report

EXAMPLE_BANNER = "EXAMPLE DATA, not a solver result."
NOT_CONVERGED = "Warning: the mesh is NOT CONVERGED, so peak stresses and margins are unreliable."


def verdict(report: Report) -> str:
    reasons = [
        f"part '{p.name}' has a negative margin ({p.margin_of_safety:.2f})"
        for p in report.parts
        if p.margin_of_safety < 0
    ]
    if not report.frequency_ok:
        reasons.append(
            f"the lowest natural frequency ({report.first_frequency_Hz:g} Hz) is below the "
            f"required {report.modal.required_min_frequency_Hz:g} Hz"
        )
    why = "; ".join(reasons) if reasons else "all margins are zero or higher and the frequency requirement is met"
    return f"{report.design_name}: {report.result}, because {why}."


def margins(report: Report) -> str:
    lines = [f"Safety factor {report.safety_factor:g}. MS = allowable / (stress x safety factor) - 1."]
    for part in sorted(report.parts, key=lambda p: p.margin_of_safety):
        target_MPa = part.allowable_MPa / report.safety_factor
        lines.append(
            f"{part.name} ({part.material}): stress {part.max_von_mises_MPa:g} MPa, allowable "
            f"{part.allowable_MPa:g} MPa, margin {part.margin_of_safety:.2f}. "
            f"A margin of zero or higher needs stress at or below {target_MPa:.4g} MPa."
        )
    return "\n".join(lines)


def frequencies(report: Report) -> str:
    values = ", ".join(f"{f:g}" for f in sorted(report.modal.natural_frequencies_Hz))
    state = "meets" if report.frequency_ok else "does not meet"
    return (
        f"Natural frequencies (Hz): {values}. The lowest, {report.first_frequency_Hz:g} Hz, {state} "
        f"the required minimum of {report.modal.required_min_frequency_Hz:g} Hz."
    )


def displacement(report: Report) -> str:
    return f"Maximum displacement: {report.max_displacement_mm:g} mm."


def mesh(report: Report) -> str:
    state = "converged" if report.mesh.converged else "NOT CONVERGED"
    return f"Mesh: {report.mesh.element_count} elements, {state}."


def loads(report: Report) -> str:
    case = report.load_case
    return (
        f"Load case: {case.g_x:g} g in x, {case.g_y:g} g in y, {case.g_z:g} g in z. "
        f"Boundary condition: {case.boundary_condition}."
    )


def limits(report: Report) -> str:
    return "\n".join(
        ["Assumptions:", *(f"- {a}" for a in report.assumptions), "Limits:", *(f"- {x}" for x in report.limits)]
    )


Section = Callable[[Report], str]

TOPICS: list[tuple[str, Section]] = [
    (r"\b(why|fail|pass|result|verdict|summar)", verdict),
    (r"\b(margin|stress|part|weak|strength)", margins),
    (r"\b(frequenc|modal\b|modes?\b|vibrat|hz\b|resonan)", frequencies),
    (r"\b(displace|deflect|bend)", displacement),
    (r"\b(mesh|converg|element)", mesh),
    (r"\b(load|boundary|fixed|accelerat)", loads),
    (r"\b(assum|limit|trust|accura|reliab)", limits),
]
SECTIONS: list[Section] = [section for _, section in TOPICS]


def with_warnings(report: Report, body: list[str]) -> str:
    header = []
    if report.is_example:
        header.append(EXAMPLE_BANNER)
    if not report.mesh.converged:
        header.append(NOT_CONVERGED)
    return "\n".join(header + body)


def facts(report: Report) -> str:
    """Every section of the report as plain text."""
    return with_warnings(report, [section(report) for section in SECTIONS])


def explain(report: Report, question: str) -> str:
    asked = question.lower()
    body = [section(report) for pattern, section in TOPICS if re.search(pattern, asked)]
    if not body:
        body = [
            "I can't answer that from this report. Ask about the result, margins, frequencies, "
            "displacement, mesh, loads, or assumptions and limits.",
            verdict(report),
        ]
    return with_warnings(report, body)
