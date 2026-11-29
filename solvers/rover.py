"""Static sideways tip-over of a wheeled rover on a slope.

A rigid rover with its centre of gravity (CG) midway between the wheels starts to tip when the
weight line passes outside the downhill wheel contact:

    CG height       h = ground clearance + CG height above the chassis floor
    tip angle       theta_tip = atan((track / 2) / h)
    margin          MS = tan(theta_tip) / (safety factor x tan(slope)) - 1

Gravity cancels out, so the static tip angle is the same on Earth, the Moon and Mars.
"""

import math
from dataclasses import dataclass

from solvers.beam import OutOfRange, require_positive


@dataclass(frozen=True)
class RoverResult:
    cg_height_mm: float
    tip_angle_deg: float
    margin_of_safety: float


@dataclass
class Rover:
    track_width_mm: float
    ground_clearance_mm: float
    cg_above_floor_mm: float
    slope_deg: float
    safety_factor: float = 1.5

    def analyse(self) -> RoverResult:
        """Return the results, or raise OutOfRange for invalid inputs."""
        require_positive(self, ("track_width_mm", "ground_clearance_mm", "cg_above_floor_mm", "slope_deg", "safety_factor"))
        if self.slope_deg >= 90:
            raise OutOfRange("slope_deg must be below 90")
        if self.safety_factor < 1:
            raise OutOfRange("safety_factor must be at least 1")
        height_mm = self.ground_clearance_mm + self.cg_above_floor_mm
        tip_tangent = self.track_width_mm / 2 / height_mm
        return RoverResult(
            cg_height_mm=height_mm,
            tip_angle_deg=math.degrees(math.atan(tip_tangent)),
            margin_of_safety=tip_tangent / (self.safety_factor * math.tan(math.radians(self.slope_deg))) - 1,
        )
