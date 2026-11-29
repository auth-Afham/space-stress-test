"""Report JSON format. Units are carried in field names: MPa, mm, Hz, g (standard gravity)."""

import math
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

MARGIN_TOLERANCE = 0.005  # absolute, dimensionless; allows for rounding in stored margins

PositiveFloat = Annotated[float, Field(gt=0)]
Text = Annotated[str, Field(min_length=1, max_length=300)]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Part(Strict):
    name: Text
    material: Text
    max_von_mises_MPa: PositiveFloat
    allowable_MPa: PositiveFloat
    margin_of_safety: float


class Modal(Strict):
    required_min_frequency_Hz: PositiveFloat
    natural_frequencies_Hz: Annotated[list[PositiveFloat], Field(min_length=1, max_length=50)]


class Mesh(Strict):
    element_count: Annotated[int, Field(gt=0)]
    converged: bool


class LoadCase(Strict):
    g_x: float
    g_y: float
    g_z: float
    boundary_condition: Text


class Report(Strict):
    """One structural stress-test result.

    Margin of safety: MS = allowable / (stress * safety_factor) - 1.
    The result is FAIL if any MS < 0 or the lowest natural frequency is below the requirement.
    """

    schema_version: Literal[1]
    is_example: bool
    design_name: Text
    result: Literal["PASS", "FAIL"]
    safety_factor: Annotated[float, Field(ge=1)]
    parts: Annotated[list[Part], Field(min_length=1, max_length=500)]
    modal: Modal
    max_displacement_mm: Annotated[float, Field(ge=0)]
    mesh: Mesh
    load_case: LoadCase
    assumptions: Annotated[list[Text], Field(min_length=1, max_length=50)]
    limits: Annotated[list[Text], Field(min_length=1, max_length=50)]

    @property
    def first_frequency_Hz(self) -> float:
        return min(self.modal.natural_frequencies_Hz)

    @property
    def frequency_ok(self) -> bool:
        return self.first_frequency_Hz >= self.modal.required_min_frequency_Hz

    @model_validator(mode="after")
    def check_consistency(self) -> "Report":
        for part in self.parts:
            expected = part.allowable_MPa / (part.max_von_mises_MPa * self.safety_factor) - 1
            if not math.isclose(part.margin_of_safety, expected, abs_tol=MARGIN_TOLERANCE):
                raise ValueError(
                    f"part '{part.name}': stored margin {part.margin_of_safety} does not match "
                    f"the value {expected:.4f} computed from its stress and allowable"
                )
        failed = not self.frequency_ok or any(p.margin_of_safety < 0 for p in self.parts)
        expected_result = "FAIL" if failed else "PASS"
        if self.result != expected_result:
            raise ValueError(f"result is {self.result} but the numbers give {expected_result}")
        return self
