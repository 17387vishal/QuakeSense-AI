from datetime import datetime, timezone
from typing import Optional
from pydantic import BaseModel, Field, field_validator, ConfigDict


class EarthquakeBase(BaseModel):
    event_id: str = Field(..., description="Unique USGS event ID, e.g. 'us7000m123'")
    timestamp_utc: datetime = Field(..., description="Event origin time in UTC")
    latitude: float = Field(..., ge=-90.0, le=90.0, description="Latitude in decimal degrees [-90, 90]")
    longitude: float = Field(..., ge=-180.0, le=180.0, description="Longitude in decimal degrees [-180, 180]")
    depth_km: float = Field(..., ge=-10.0, description="Focal depth in kilometers")
    magnitude: float = Field(..., description="Estimated earthquake magnitude")
    magnitude_type: Optional[str] = Field(None, description="Magnitude scale, e.g. 'ml', 'mww', 'mb'")
    place: Optional[str] = Field(None, description="Descriptive geographic location")
    status: Optional[str] = Field(None, description="Review status, e.g. 'reviewed', 'automatic'")
    source: str = Field("usgs", description="Originating catalog source")
    event_url: Optional[str] = Field(None, description="Canonical web URL for the event")

    @field_validator("timestamp_utc", mode="before")
    @classmethod
    def ensure_utc_tz(cls, v: datetime | str | int | float) -> datetime:
        if isinstance(v, (int, float)):
            # Epoch milliseconds (common in USGS GeoJSON)
            return datetime.fromtimestamp(v / 1000.0, tz=timezone.utc)
        if isinstance(v, str):
            dt = datetime.fromisoformat(v.replace("Z", "+00:00"))
            if dt.tzinfo is None:
                return dt.replace(tzinfo=timezone.utc)
            return dt.astimezone(timezone.utc)
        if isinstance(v, datetime):
            if v.tzinfo is None:
                return v.replace(tzinfo=timezone.utc)
            return v.astimezone(timezone.utc)
        raise ValueError(f"Invalid timestamp format: {v}")


class EarthquakeCreate(EarthquakeBase):
    pass


class EarthquakeRead(EarthquakeBase):
    id: Optional[int] = None
    created_at_utc: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class EarthquakeFilterParams(BaseModel):
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
    min_magnitude: Optional[float] = Field(None, ge=0.0)
    max_magnitude: Optional[float] = Field(None, le=10.0)
    min_depth: Optional[float] = None
    max_depth: Optional[float] = None
    min_latitude: Optional[float] = Field(None, ge=-90.0, le=90.0)
    max_latitude: Optional[float] = Field(None, ge=-90.0, le=90.0)
    min_longitude: Optional[float] = Field(None, ge=-180.0, le=180.0)
    max_longitude: Optional[float] = Field(None, ge=-180.0, le=180.0)
    limit: int = Field(100, ge=1, le=5000)
    offset: int = Field(0, ge=0)
