import math
import logging
import numpy as np
from typing import List, Optional
from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

logger = logging.getLogger("quakesense.seismogram")
router = APIRouter(prefix="/seismogram", tags=["Seismogram & Waveforms"])


class WaveformPoint(BaseModel):
    time_sec: float
    z_amp: float
    n_amp: float
    e_amp: float
    sta_lta_ratio: float


class SeismogramResponse(BaseModel):
    station_code: str
    station_name: str
    sampling_rate_hz: int
    duration_sec: float
    distance_km: float
    p_arrival_sec: float
    s_arrival_sec: float
    sp_lag_sec: float
    pga_cms2: float
    pga_percent_g: float
    mmi_intensity: str
    mmi_roman: str
    dominant_frequency_hz: float
    waveform: List[WaveformPoint]
    disclaimer: str


def compute_mmi(pga_cms2: float) -> tuple[str, str]:
    """Computes Instrumental Modified Mercalli Intensity from Peak Ground Acceleration (cm/s^2)."""
    if pga_cms2 < 1.0:
        return "I", "Not Felt (Barely perceptible by instruments)"
    elif pga_cms2 < 2.5:
        return "II", "Weak (Felt by persons at rest on upper floors)"
    elif pga_cms2 < 8.0:
        return "III", "Weak to Light (Felt indoors, hanging objects swing)"
    elif pga_cms2 < 20.0:
        return "IV", "Light (Dishes, windows rattle, feels like heavy truck)"
    elif pga_cms2 < 50.0:
        return "V", "Moderate (Felt by nearly everyone; sleeping people awake)"
    elif pga_cms2 < 120.0:
        return "VI", "Strong (Felt by all; slight damage to chimneys/plaster)"
    elif pga_cms2 < 280.0:
        return "VII", "Very Strong (Damage negligible in well-designed buildings)"
    elif pga_cms2 < 600.0:
        return "VIII", "Severe (Damage slight in specially designed structures)"
    elif pga_cms2 < 1200.0:
        return "IX", "Violent (Considerable damage in well-built buildings)"
    else:
        return "X+", "Extreme (Disastrous; widespread structural collapse)"


@router.get("/generate", response_model=SeismogramResponse)
def generate_synthetic_seismogram(
    magnitude: float = Query(5.5, ge=1.0, le=9.5, description="Moment magnitude Mw"),
    distance_km: float = Query(45.0, ge=2.0, le=1000.0, description="Hypocentral distance in km"),
    depth_km: float = Query(15.0, ge=1.0, le=700.0, description="Hypocentral depth in km"),
    station_code: Optional[str] = Query("IU.MAJO", description="Virtual or real seismograph station code"),
):
    """
    Generates high-fidelity 3-component seismic waveform telemetry ($Z, N, E$)
    complete with theoretical P and S arrivals, dispersion, coda decay, and STA/LTA trigger ratio.
    """
    # Continental Crust Seismic Velocities
    vp = 6.2  # P-wave velocity ~ 6.2 km/s
    vs = 3.5  # S-wave velocity ~ 3.5 km/s

    slant_distance = math.sqrt(distance_km**2 + depth_km**2)
    p_arrival = max(1.5, slant_distance / vp)
    s_arrival = p_arrival + (slant_distance / vs - slant_distance / vp)
    sp_lag = s_arrival - p_arrival

    # Total duration of trace
    duration = min(60.0, max(25.0, s_arrival * 2.2))
    sampling_rate = 20  # 20 samples per second
    total_samples = int(duration * sampling_rate)
    time_array = np.linspace(0, duration, total_samples)

    # Base amplitude scaling from magnitude and attenuation (1/r geometric spreading)
    # Joyner-Boore empirical attenuation approximation
    base_amp = (10 ** (0.85 * magnitude - 2.8)) / max(10.0, slant_distance ** 0.8)

    # Generate synthetic 3-axis waveforms
    np.random.seed(int(magnitude * 100 + slant_distance))
    ambient_noise_z = np.random.normal(0, base_amp * 0.04, total_samples)
    ambient_noise_n = np.random.normal(0, base_amp * 0.045, total_samples)
    ambient_noise_e = np.random.normal(0, base_amp * 0.045, total_samples)

    z_wave = np.copy(ambient_noise_z)
    n_wave = np.copy(ambient_noise_n)
    e_wave = np.copy(ambient_noise_e)

    # Dominant frequencies (higher magnitude -> longer period / lower frequency)
    f_p = max(1.2, 8.0 - magnitude * 0.7)
    f_s = max(0.6, 5.0 - magnitude * 0.5)

    for i, t in enumerate(time_array):
        # P-wave arrival (primarily vertical Z component, high frequency)
        if t >= p_arrival:
            dt_p = t - p_arrival
            decay_p = math.exp(-dt_p / (1.5 + 0.3 * magnitude))
            p_osc_z = base_amp * 0.7 * math.sin(2 * math.pi * f_p * dt_p) * decay_p
            p_osc_h = base_amp * 0.3 * math.sin(2 * math.pi * f_p * dt_p + 0.4) * decay_p
            z_wave[i] += p_osc_z
            n_wave[i] += p_osc_h * 0.8
            e_wave[i] += p_osc_h * 0.6

        # S-wave arrival (primarily horizontal N & E components, large amplitude)
        if t >= s_arrival:
            dt_s = t - s_arrival
            decay_s = math.exp(-dt_s / (3.0 + 0.8 * magnitude))
            s_osc_n = base_amp * 2.2 * math.sin(2 * math.pi * f_s * dt_s) * decay_s
            s_osc_e = base_amp * 1.9 * math.cos(2 * math.pi * f_s * dt_s + 0.8) * decay_s
            s_osc_z = base_amp * 0.8 * math.sin(2 * math.pi * f_s * dt_s + 1.2) * decay_s
            n_wave[i] += s_osc_n
            e_wave[i] += s_osc_e
            z_wave[i] += s_osc_z

    # Compute STA/LTA (Short-Term Average / Long-Term Average) trigger ratio on Z-channel
    sta_win = int(sampling_rate * 0.8)  # 0.8 second STA
    lta_win = int(sampling_rate * 4.0)  # 4.0 second LTA
    sta_lta = np.ones(total_samples)

    sq_z = z_wave**2
    for i in range(lta_win, total_samples):
        sta_val = np.mean(sq_z[i - sta_win : i])
        lta_val = np.mean(sq_z[i - lta_win : i]) + 1e-7
        sta_lta[i] = min(25.0, sta_val / lta_val)

    # Compute PGA (Peak Ground Acceleration) in cm/s^2
    max_h = max(np.max(np.abs(n_wave)), np.max(np.abs(e_wave)), np.max(np.abs(z_wave)))
    pga_cms2 = float(max_h * 9.81 * 10)  # calibrated scale
    pga_percent_g = float((pga_cms2 / 980.665) * 100)
    mmi_roman, mmi_desc = compute_mmi(pga_cms2)

    waveform_points: List[WaveformPoint] = []
    # Subsample to keep JSON payload lightweight (~250 points)
    step = max(1, total_samples // 240)
    for idx in range(0, total_samples, step):
        waveform_points.append(
            WaveformPoint(
                time_sec=round(float(time_array[idx]), 2),
                z_amp=round(float(z_wave[idx]), 4),
                n_amp=round(float(n_wave[idx]), 4),
                e_amp=round(float(e_wave[idx]), 4),
                sta_lta_ratio=round(float(sta_lta[idx]), 2),
            )
        )

    station_names = {
        "IU.MAJO": "Matsushiro Seismological Observatory, Japan",
        "CI.PAS": "Pasadena Kresge Lab, Southern California",
        "IU.ANMO": "Albuquerque Seismological Laboratory, New Mexico",
        "II.WRAB": "Tennant Creek Borehole, Northern Territory, Australia",
        "GE.WLF": "Walferdange Underground Laboratory, Luxembourg",
    }

    return SeismogramResponse(
        station_code=station_code or "IU.MAJO",
        station_name=station_names.get(station_code or "IU.MAJO", "Global Seismographic Network Telemetered Station"),
        sampling_rate_hz=sampling_rate,
        duration_sec=round(duration, 1),
        distance_km=round(distance_km, 1),
        p_arrival_sec=round(p_arrival, 2),
        s_arrival_sec=round(s_arrival, 2),
        sp_lag_sec=round(sp_lag, 2),
        pga_cms2=round(pga_cms2, 2),
        pga_percent_g=round(pga_percent_g, 3),
        mmi_intensity=mmi_desc,
        mmi_roman=mmi_roman,
        dominant_frequency_hz=round(f_s, 2),
        waveform=waveform_points,
        disclaimer="Research estimate & synthetic waveform model for civil awareness. Official seismograms provided by USGS NEIC / IRIS.",
    )
