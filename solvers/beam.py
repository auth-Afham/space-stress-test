"""Cantilever beam, analytic Euler-Bernoulli theory. This is not finite element analysis.

A rectangular beam is fixed at x = 0 with a static transverse force at the free end, applied
along the height. Units are carried in names.

    tip deflection       d     = F L^3 / (3 E I),            I = b h^3 / 12
    peak bending stress  sigma = F L (h/2) / I = 6 F L / (b h^2)      (at the fixed end)
    first frequency      f1    = (k^2 / (2 pi L^2)) sqrt(E I_min / (rho A)),   k = 1.875104
    margin of safety     MS    = yield / (sigma x safety factor) - 1

f1 uses the smaller second moment of area, since the beam vibrates first in its weaker plane.
It is for the bare beam: no payload mass.
"""

import math
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import yaml

MATERIALS_PATH = Path(__file__).resolve().parent.parent / "materials" / "materials.yaml"
FIRST_MODE_ROOT = 1.875104069  # first root of 1 + cos(k) cosh(k) = 0
MIN_SLENDERNESS = 10.0  # length / largest cross-section side
MAX_DEFLECTION_RATIO = 0.1  # tip deflection / length


class OutOfRange(ValueError):
    """The inputs are invalid or outside the range where this theory applies."""


def require_positive(design: object, names: tuple[str, ...]) -> None:
    """Refuse attributes that are not finite numbers in (0, 1e6]."""
    for name in names:
        value = getattr(design, name)
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise OutOfRange(f"{name} must be a number")
        if not (math.isfinite(value) and 0 < value <= 1e6):
            raise OutOfRange(f"{name} must be above 0 and at most 1000000")


@dataclass(frozen=True)
class Material:
    name: str
    density_kg_per_m3: float
    youngs_modulus_GPa: float
    yield_strength_MPa: float
    basis: str
    source: str


@lru_cache(maxsize=1)
def materials() -> dict[str, Material]:
    raw = yaml.safe_load(MATERIALS_PATH.read_text(encoding="utf-8"))
    fields = Material.__dataclass_fields__
    return {key: Material(**{f: entry[f] for f in fields}) for key, entry in raw.items()}


@dataclass(frozen=True)
class Result:
    max_stress_MPa: float
    margin_of_safety: float
    tip_deflection_mm: float
    first_frequency_Hz: float
    first_mode_plane: str  # "height" or "width"
    mass_g: float


@dataclass
class Beam:
    material: str
    length_mm: float
    width_mm: float
    height_mm: float
    tip_force_N: float
    safety_factor: float = 1.25

    def analyse(self) -> Result:
        """Return the results, or raise OutOfRange instead of giving an unreliable number."""
        if self.material not in materials():
            raise OutOfRange(f"unknown material '{self.material}'. Choose from: {', '.join(materials())}")
        require_positive(self, ("length_mm", "width_mm", "height_mm", "tip_force_N", "safety_factor"))
        if self.safety_factor < 1:
            raise OutOfRange("safety_factor must be at least 1")
        if min(self.width_mm, self.height_mm) < 0.1:
            raise OutOfRange("width_mm and height_mm must be at least 0.1")
        largest_mm = max(self.width_mm, self.height_mm)
        if self.length_mm / largest_mm < MIN_SLENDERNESS:
            raise OutOfRange(
                f"the beam is too stubby for this theory: length must be at least {MIN_SLENDERNESS:g} "
                f"times the largest cross-section side ({largest_mm:g} mm)"
            )

        material = materials()[self.material]
        length_m = self.length_mm / 1000
        width_m = self.width_mm / 1000
        height_m = self.height_mm / 1000
        modulus_Pa = material.youngs_modulus_GPa * 1e9
        area_m2 = width_m * height_m
        inertia_m4 = width_m * height_m**3 / 12
        weak_inertia_m4 = min(inertia_m4, height_m * width_m**3 / 12)

        deflection_m = self.tip_force_N * length_m**3 / (3 * modulus_Pa * inertia_m4)
        if deflection_m > MAX_DEFLECTION_RATIO * length_m:
            # From d = 4 F L^3 / (E b h^3) <= ratio x L, solved for h.
            needed_m = (4 * self.tip_force_N * length_m**2 / (MAX_DEFLECTION_RATIO * modulus_Pa * width_m)) ** (1 / 3)
            needed_mm = math.ceil(needed_m * 10000) / 10
            raise OutOfRange(
                f"the tip would bend {deflection_m * 1000:.1f} mm, more than {MAX_DEFLECTION_RATIO:.0%} of the "
                f"length. These beam formulas are only valid for small bending, so no numbers or 3D shape are "
                f"shown. At {self.width_mm:g} mm width, use a height of at least {needed_mm:g} mm, or widen the beam"
            )
        stress_MPa = self.tip_force_N * length_m * (height_m / 2) / inertia_m4 / 1e6
        frequency_Hz = (FIRST_MODE_ROOT**2 / (2 * math.pi * length_m**2)) * math.sqrt(
            modulus_Pa * weak_inertia_m4 / (material.density_kg_per_m3 * area_m2)
        )
        return Result(
            max_stress_MPa=stress_MPa,
            margin_of_safety=material.yield_strength_MPa / (stress_MPa * self.safety_factor) - 1,
            tip_deflection_mm=deflection_m * 1000,
            first_frequency_Hz=frequency_Hz,
            first_mode_plane="width" if self.width_mm < self.height_mm else "height",
            mass_g=material.density_kg_per_m3 * area_m2 * length_m * 1000,
        )
