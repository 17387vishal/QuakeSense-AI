from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import desc

from backend.app.db.session import get_db
from backend.app.models.earthquake import EarthquakeEvent
from backend.app.schemas.common import APIResponse
from backend.app.schemas.earthquake import EarthquakeRead
from backend.app.services.ingestion import IngestionService

router = APIRouter(prefix="/earthquakes", tags=["Earthquakes"])


@router.get("", response_model=APIResponse[List[EarthquakeRead]])
def list_earthquakes(
    min_magnitude: Optional[float] = Query(None, ge=0.0, description="Minimum magnitude filter"),
    max_magnitude: Optional[float] = Query(None, le=10.0, description="Maximum magnitude filter"),
    start_time: Optional[datetime] = Query(None, description="Start time UTC"),
    end_time: Optional[datetime] = Query(None, description="End time UTC"),
    min_lat: Optional[float] = Query(None, ge=-90.0, le=90.0),
    max_lat: Optional[float] = Query(None, ge=-90.0, le=90.0),
    min_lon: Optional[float] = Query(None, ge=-180.0, le=180.0),
    max_lon: Optional[float] = Query(None, ge=-180.0, le=180.0),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """Retrieve catalog earthquake events matching spatiotemporal criteria."""
    q = db.query(EarthquakeEvent)

    if min_magnitude is not None:
        q = q.filter(EarthquakeEvent.magnitude >= min_magnitude)
    if max_magnitude is not None:
        q = q.filter(EarthquakeEvent.magnitude <= max_magnitude)
    if start_time is not None:
        q = q.filter(EarthquakeEvent.timestamp_utc >= start_time)
    if end_time is not None:
        q = q.filter(EarthquakeEvent.timestamp_utc <= end_time)
    if min_lat is not None:
        q = q.filter(EarthquakeEvent.latitude >= min_lat)
    if max_lat is not None:
        q = q.filter(EarthquakeEvent.latitude <= max_lat)
    if min_lon is not None:
        q = q.filter(EarthquakeEvent.longitude >= min_lon)
    if max_lon is not None:
        q = q.filter(EarthquakeEvent.longitude <= max_lon)

    total = q.count()
    events = q.order_by(desc(EarthquakeEvent.timestamp_utc)).offset(offset).limit(limit).all()

    # Convert to schema
    data = [EarthquakeRead.model_validate(ev) for ev in events]
    return APIResponse(
        success=True,
        data=data,
        message=f"Retrieved {len(data)} events (total matching: {total})",
    )


@router.get("/{event_id}", response_model=APIResponse[EarthquakeRead])
def get_earthquake_by_id(event_id: str, db: Session = Depends(get_db)):
    """Retrieve a single earthquake event by its unique source event ID."""
    ev = db.query(EarthquakeEvent).filter(EarthquakeEvent.event_id == event_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail=f"Earthquake event '{event_id}' not found.")
    return APIResponse(success=True, data=EarthquakeRead.model_validate(ev))


@router.post("/ingest", response_model=APIResponse[dict])
async def trigger_ingestion(
    days_back: int = Query(7, ge=1, le=90, description="Number of past days to ingest"),
    min_magnitude: float = Query(2.5, ge=0.0),
    region_code: Optional[str] = Query(None, description="Optional region code to bound coordinates"),
    db: Session = Depends(get_db),
):
    """Trigger USGS catalog ingestion for the given timeframe."""
    from datetime import timedelta
    end_time = datetime.now()
    start_time = end_time - timedelta(days=days_back)

    service = IngestionService(db_session=db)
    result = await service.run_pipeline(
        start_time=start_time,
        end_time=end_time,
        min_magnitude=min_magnitude,
    )
    return APIResponse(success=True, data=result, message="Ingestion pipeline completed.")
