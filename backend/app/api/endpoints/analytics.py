from datetime import datetime, timezone, timedelta
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import func, desc

from backend.app.db.session import get_db
from backend.app.models.earthquake import EarthquakeEvent, Region, GridCell, ModelVersion
from backend.app.schemas.common import APIResponse

router = APIRouter(prefix="/analytics", tags=["Analytics & Seismology"])


@router.get("/overview", response_model=APIResponse[Dict[str, Any]])
def get_analytics_overview(db: Session = Depends(get_db)):
    """Summary overview metrics of the active earthquake catalog."""
    total_count = db.query(func.count(EarthquakeEvent.id)).scalar() or 0

    now = datetime.now(timezone.utc)
    t_24h = now - timedelta(hours=24)
    t_7d = now - timedelta(days=7)

    count_24h = (
        db.query(func.count(EarthquakeEvent.id))
        .filter(EarthquakeEvent.timestamp_utc >= t_24h)
        .scalar()
        or 0
    )
    count_7d = (
        db.query(func.count(EarthquakeEvent.id))
        .filter(EarthquakeEvent.timestamp_utc >= t_7d)
        .scalar()
        or 0
    )

    max_mag = (
        db.query(func.max(EarthquakeEvent.magnitude)).scalar()
        or 0.0
    )
    avg_mag = (
        db.query(func.avg(EarthquakeEvent.magnitude)).scalar()
        or 0.0
    )
    avg_depth = (
        db.query(func.avg(EarthquakeEvent.depth_km)).scalar()
        or 0.0
    )

    # Significant events (M >= 5.0) in past 7 days
    sig_events = (
        db.query(EarthquakeEvent)
        .filter(
            EarthquakeEvent.timestamp_utc >= t_7d,
            EarthquakeEvent.magnitude >= 5.0,
        )
        .order_by(desc(EarthquakeEvent.magnitude))
        .limit(5)
        .all()
    )

    return APIResponse(
        success=True,
        data={
            "total_catalog_events": total_count,
            "events_24h": count_24h,
            "events_7d": count_7d,
            "max_magnitude": round(float(max_mag), 2),
            "mean_magnitude": round(float(avg_mag), 2),
            "mean_depth_km": round(float(avg_depth), 2),
            "significant_events_count": len(sig_events),
            "top_significant_events": [
                {
                    "event_id": e.event_id,
                    "magnitude": e.magnitude,
                    "place": e.place,
                    "depth_km": e.depth_km,
                    "timestamp_utc": e.timestamp_utc.isoformat(),
                    "latitude": e.latitude,
                    "longitude": e.longitude,
                }
                for e in sig_events
            ],
        },
    )


@router.get("/timeseries", response_model=APIResponse[List[Dict[str, Any]]])
def get_activity_timeseries(
    days: int = Query(14, ge=1, le=90),
    db: Session = Depends(get_db),
):
    """Daily event frequency and seismic energy release timeline."""
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    events = (
        db.query(EarthquakeEvent)
        .filter(EarthquakeEvent.timestamp_utc >= cutoff)
        .order_by(EarthquakeEvent.timestamp_utc.asc())
        .all()
    )

    # Group by date YYYY-MM-DD
    grouped: Dict[str, Dict[str, Any]] = {}
    for ev in events:
        d_str = ev.timestamp_utc.strftime("%Y-%m-%d")
        if d_str not in grouped:
            grouped[d_str] = {
                "date": d_str,
                "count": 0,
                "max_magnitude": 0.0,
                "m4_plus_count": 0,
                "m5_plus_count": 0,
                "energy_joules": 0.0,
            }
        grouped[d_str]["count"] += 1
        grouped[d_str]["max_magnitude"] = max(grouped[d_str]["max_magnitude"], ev.magnitude)
        if ev.magnitude >= 4.0:
            grouped[d_str]["m4_plus_count"] += 1
        if ev.magnitude >= 5.0:
            grouped[d_str]["m5_plus_count"] += 1
        # E = 10^(4.8 + 1.5M)
        grouped[d_str]["energy_joules"] += 10 ** (4.8 + 1.5 * ev.magnitude)

    result = []
    import math
    for d_str in sorted(grouped.keys()):
        item = grouped[d_str]
        item["energy_log10"] = round(math.log10(max(item["energy_joules"], 1.0)), 2)
        item["max_magnitude"] = round(item["max_magnitude"], 2)
        del item["energy_joules"]
        result.append(item)

    return APIResponse(success=True, data=result)


@router.get("/distributions", response_model=APIResponse[Dict[str, Any]])
def get_distributions(db: Session = Depends(get_db)):
    """Magnitude brackets and focal depth breakdown."""
    events = db.query(EarthquakeEvent).all()
    if not events:
        return APIResponse(
            success=True,
            data={
                "magnitude_distribution": {
                    "M3.0-3.9": 0,
                    "M4.0-4.9": 0,
                    "M5.0-5.9": 0,
                    "M6.0-6.9": 0,
                    "M7.0+": 0,
                },
                "depth_distribution": {
                    "Shallow (<30km)": 0,
                    "Lower Crust (30-70km)": 0,
                    "Intermediate (70-300km)": 0,
                    "Deep (>300km)": 0,
                },
                "gutenberg_richter": {
                    "b_value": 1.0,
                    "standard_error": 0.0,
                    "mc": 3.5,
                    "sample_size": 0,
                },
            },
        )

    mags = [e.magnitude for e in events]
    depths = [e.depth_km for e in events]

    mag_bins = {"M3.0-3.9": 0, "M4.0-4.9": 0, "M5.0-5.9": 0, "M6.0-6.9": 0, "M7.0+": 0}
    for m in mags:
        if m < 4.0:
            mag_bins["M3.0-3.9"] += 1
        elif m < 5.0:
            mag_bins["M4.0-4.9"] += 1
        elif m < 6.0:
            mag_bins["M5.0-5.9"] += 1
        elif m < 7.0:
            mag_bins["M6.0-6.9"] += 1
        else:
            mag_bins["M7.0+"] += 1

    depth_bins = {
        "Shallow (<30km)": 0,
        "Lower Crust (30-70km)": 0,
        "Intermediate (70-300km)": 0,
        "Deep (>300km)": 0,
    }
    for d in depths:
        if d < 30.0:
            depth_bins["Shallow (<30km)"] += 1
        elif d < 70.0:
            depth_bins["Lower Crust (30-70km)"] += 1
        elif d < 300.0:
            depth_bins["Intermediate (70-300km)"] += 1
        else:
            depth_bins["Deep (>300km)"] += 1

    # Gutenberg-Richter b-value estimation (Aki 1965 MLE) for M >= 3.5
    filtered_m = [m for m in mags if m >= 3.5]
    b_val = 1.0
    se = 0.0
    if len(filtered_m) >= 5:
        import numpy as np
        mean_m = sum(filtered_m) / len(filtered_m)
        b_val = (np.log10(np.e)) / (mean_m - (3.5 - 0.05))
        se = b_val / np.sqrt(len(filtered_m))

    return APIResponse(
        success=True,
        data={
            "magnitude_distribution": mag_bins,
            "depth_distribution": depth_bins,
            "gutenberg_richter": {
                "b_value": round(float(b_val), 3),
                "standard_error": round(float(se), 3),
                "mc": 3.5,
                "sample_size": len(filtered_m),
            },
        },
    )
