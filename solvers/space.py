"""Satellite, telescope and deep-space radio models. All are first-order textbook formulas.

    circular orbit      T = 2 pi sqrt(a^3 / mu),  v = sqrt(mu / a),  a = Earth radius + altitude
    solar array         P = S x area x efficiency x sunlight fraction   (orbit average)
    diffraction limit   theta = 1.22 wavelength / mirror diameter       (radians)
    radio link          G = eff (pi D / wavelength)^2
                        Pr = P Gt Gr (wavelength / (4 pi d))^2
                        data rate = Pr / (k T x required Eb/N0)
"""

import math
from dataclasses import dataclass

from solvers.beam import OutOfRange, require_positive

EARTH_MU_km3_per_s2 = 398600.4418  # WGS 84
EARTH_RADIUS_km = 6378.137  # WGS 84 equatorial radius
SIDEREAL_DAY_min = 1436.0682  # one turn of the Earth relative to the stars
LOWEST_ORBIT_km = 160.0  # below this, air drag brings a satellite down within days
SOLAR_CONSTANT_W_per_m2 = 1361.0  # sunlight at the Earth's distance from the Sun
ARCSEC_PER_RADIAN = 180 / math.pi * 3600
HUBBLE_MIRROR_m = 2.4
LIGHT_SPEED_m_per_s = 299_792_458.0  # exact
BOLTZMANN_J_per_K = 1.380649e-23  # exact
AU_m = 149_597_870_700.0  # exact


@dataclass(frozen=True)
class OrbitResult:
    period_min: float
    speed_km_per_s: float


@dataclass
class Orbit:
    """A circular orbit around a spherical Earth."""

    altitude_km: float

    def analyse(self) -> OrbitResult:
        require_positive(self, ("altitude_km",))
        if self.altitude_km < LOWEST_ORBIT_km:
            raise OutOfRange(
                f"below {LOWEST_ORBIT_km:g} km the air drags a satellite down within days, so there is "
                "no stable orbit to calculate. Raise altitude_km"
            )
        radius_km = EARTH_RADIUS_km + self.altitude_km
        return OrbitResult(
            period_min=2 * math.pi * math.sqrt(radius_km**3 / EARTH_MU_km3_per_s2) / 60,
            speed_km_per_s=math.sqrt(EARTH_MU_km3_per_s2 / radius_km),
        )


@dataclass(frozen=True)
class PowerResult:
    average_power_W: float
    spare_power_W: float


@dataclass
class SolarArray:
    """Flat panels pointed straight at the Sun whenever the satellite is in sunlight."""

    area_m2: float
    load_W: float
    efficiency: float
    sunlight_fraction: float

    def analyse(self) -> PowerResult:
        require_positive(self, ("area_m2", "load_W", "efficiency", "sunlight_fraction"))
        if self.efficiency > 1 or self.sunlight_fraction > 1:
            raise OutOfRange("efficiency and sunlight_fraction are fractions, so they can't exceed 1")
        power_W = SOLAR_CONSTANT_W_per_m2 * self.area_m2 * self.efficiency * self.sunlight_fraction
        return PowerResult(average_power_W=power_W, spare_power_W=power_W - self.load_W)


@dataclass(frozen=True)
class TelescopeResult:
    resolution_arcsec: float
    light_vs_hubble: float


@dataclass
class Telescope:
    """An ideal circular mirror in space, limited only by diffraction."""

    mirror_m: float
    wavelength_nm: float

    def analyse(self) -> TelescopeResult:
        require_positive(self, ("mirror_m", "wavelength_nm"))
        return TelescopeResult(
            resolution_arcsec=1.22 * self.wavelength_nm * 1e-9 / self.mirror_m * ARCSEC_PER_RADIAN,
            light_vs_hubble=(self.mirror_m / HUBBLE_MIRROR_m) ** 2,
        )


@dataclass(frozen=True)
class LinkResult:
    data_rate_bit_per_s: float
    one_way_hours: float


@dataclass
class RadioLink:
    """An ideal radio downlink: perfect pointing and no losses other than distance and noise."""

    dish_m: float
    power_W: float
    distance_au: float
    frequency_GHz: float
    ground_dish_m: float
    dish_efficiency: float
    noise_temperature_K: float
    required_ebn0: float

    def analyse(self) -> LinkResult:
        require_positive(
            self,
            ("dish_m", "power_W", "distance_au", "frequency_GHz", "ground_dish_m", "dish_efficiency",
             "noise_temperature_K", "required_ebn0"),
        )
        if self.dish_efficiency > 1:
            raise OutOfRange("dish_efficiency is a fraction, so it can't exceed 1")
        wavelength_m = LIGHT_SPEED_m_per_s / (self.frequency_GHz * 1e9)
        if min(self.dish_m, self.ground_dish_m) < 5 * wavelength_m:
            raise OutOfRange("a dish smaller than 5 wavelengths doesn't behave like a dish in this formula")
        distance_m = self.distance_au * AU_m

        def gain(diameter_m: float) -> float:
            return self.dish_efficiency * (math.pi * diameter_m / wavelength_m) ** 2

        received_W = (
            self.power_W * gain(self.dish_m) * gain(self.ground_dish_m)
            * (wavelength_m / (4 * math.pi * distance_m)) ** 2
        )
        energy_per_bit_J = BOLTZMANN_J_per_K * self.noise_temperature_K * self.required_ebn0
        return LinkResult(
            data_rate_bit_per_s=received_W / energy_per_bit_J,
            one_way_hours=distance_m / LIGHT_SPEED_m_per_s / 3600,
        )
