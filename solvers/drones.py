"""Rotorcraft on Mars: first-order lift and hover models.

    tip speed      V = pi D rpm / 60,            Mach = V / speed of sound
    rotor thrust   T = C_T rho A V^2             (A = total disc area of all rotors)
    hover power    P = T^1.5 / sqrt(2 rho A) / FM          (momentum theory with figure of merit)
    flight time    t = usable battery energy / P

C_T (thrust coefficient on this simple definition) and FM are puzzle values, chosen to be of the
right size. Coaxial rotors are treated as independent discs, which flatters them.
"""

import math
from dataclasses import dataclass

from solvers.beam import OutOfRange, require_positive

MARS_GRAVITY_m_per_s2 = 3.71
MARS_AIR_DENSITY_kg_per_m3 = 0.017  # near the surface; it changes with season and place
MARS_SOUND_SPEED_m_per_s = 233.0
ROTORS = 2


def disc_area_m2(diameter_m: float) -> float:
    return ROTORS * math.pi * diameter_m**2 / 4


@dataclass(frozen=True)
class LiftResult:
    tip_speed_m_per_s: float
    tip_mach: float
    thrust_N: float
    thrust_to_weight: float


@dataclass
class Lift:
    """Can the spinning rotors push harder than Mars pulls?"""

    rotor_diameter_m: float
    rpm: float
    mass_kg: float
    thrust_coefficient: float

    def analyse(self) -> LiftResult:
        require_positive(self, ("rotor_diameter_m", "rpm", "mass_kg", "thrust_coefficient"))
        tip_speed = math.pi * self.rotor_diameter_m * self.rpm / 60
        mach = tip_speed / MARS_SOUND_SPEED_m_per_s
        if mach >= 1:
            raise OutOfRange(
                f"the blade tips would move at Mach {mach:.2f}, faster than sound. This thrust formula "
                "doesn't apply there. Lower rpm or use a shorter rotor"
            )
        thrust = (
            self.thrust_coefficient * MARS_AIR_DENSITY_kg_per_m3
            * disc_area_m2(self.rotor_diameter_m) * tip_speed**2
        )
        return LiftResult(
            tip_speed_m_per_s=tip_speed,
            tip_mach=mach,
            thrust_N=thrust,
            thrust_to_weight=thrust / (self.mass_kg * MARS_GRAVITY_m_per_s2),
        )


@dataclass(frozen=True)
class HoverResult:
    total_mass_kg: float
    hover_power_W: float
    flight_time_s: float


@dataclass
class Hover:
    """How long can it hover? Bigger rotors need less power but weigh more."""

    rotor_diameter_m: float
    battery_kg: float
    body_mass_kg: float
    rotor_kg_per_m2: float
    battery_Wh_per_kg: float
    usable_fraction: float
    figure_of_merit: float

    def analyse(self) -> HoverResult:
        require_positive(
            self,
            ("rotor_diameter_m", "battery_kg", "body_mass_kg", "rotor_kg_per_m2", "battery_Wh_per_kg",
             "usable_fraction", "figure_of_merit"),
        )
        if self.usable_fraction > 1 or self.figure_of_merit > 1:
            raise OutOfRange("usable_fraction and figure_of_merit are fractions, so they can't exceed 1")
        area = disc_area_m2(self.rotor_diameter_m)
        mass = self.body_mass_kg + self.battery_kg + self.rotor_kg_per_m2 * area
        weight = mass * MARS_GRAVITY_m_per_s2
        power = weight**1.5 / math.sqrt(2 * MARS_AIR_DENSITY_kg_per_m3 * area) / self.figure_of_merit
        energy_J = self.battery_kg * self.battery_Wh_per_kg * self.usable_fraction * 3600
        return HoverResult(total_mass_kg=mass, hover_power_W=power, flight_time_s=energy_J / power)
