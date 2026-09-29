import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import httpx
from sqlalchemy.orm import Session
from tenacity import retry, stop_after_attempt, wait_exponential, retry_if_exception_type

from backend.app.core.config import settings
from backend.app.models.earthquake import EarthquakeEvent
from backend.app.schemas.earthquake import EarthquakeCreate

logger = logging.getLogger("quakesense.ingestion")


class USGSClient:
    def __init__(self, base_url: Optional[str] = None):
        self.base_url = (base_url or settings.USGS_API_BASE_URL).rstrip("/")

    @retry(
        stop=stop_after_attempt(settings.USGS_MAX_RETRIES),
        wait=wait_exponential(multiplier=1.5, min=2, max=20),
        retry=retry_if_exception_type((httpx.RequestError, httpx.HTTPStatusError)),
        reraise=True,
    )
    async def fetch_geojson(
        self,
        start_time: Optional[datetime] = None,
        end_time: Optional[datetime] = None,
        min_magnitude: Optional[float] = 2.5,
        min_lat: Optional[float] = None,
        max_lat: Optional[float] = None,
        min_lon: Optional[float] = None,
        max_lon: Optional[float] = None,
        updated_after: Optional[datetime] = None,
        limit: int = 2000,
    ) -> Dict[str, Any]:
        """Fetch GeoJSON from USGS ComCat API with automated retry and backoff."""
        params: Dict[str, Any] = {
            "format": "geojson",
            "limit": limit,
            "orderby": "time-asc",
        }
        if start_time:
            params["starttime"] = start_time.astimezone(timezone.utc).isoformat()
        if end_time:
            params["endtime"] = end_time.astimezone(timezone.utc).isoformat()
        if min_magnitude is not None:
            params["minmagnitude"] = min_magnitude
        if min_lat is not None and max_lat is not None:
            params["minlatitude"] = min_lat
            params["maxlatitude"] = max_lat
        if min_lon is not None and max_lon is not None:
            params["minlongitude"] = min_lon
            params["maxlongitude"] = max_lon
        if updated_after:
            params["updatedafter"] = updated_after.astimezone(timezone.utc).isoformat()

        query_url = f"{self.base_url}/query"
        logger.info(f"Querying USGS API: {query_url} with params {params}")

        async with httpx.AsyncClient(timeout=settings.USGS_REQUEST_TIMEOUT_SECONDS) as client:
            resp = await client.get(query_url, params=params)
            resp.raise_for_status()
            return resp.json()


class IngestionService:
    def __init__(self, db_session: Session, client: Optional[USGSClient] = None):
        self.db = db_session
        self.client = client or USGSClient()

    def save_raw_geojson(self, data: Dict[str, Any], tag: str = "usgs") -> Path:
        """Persist raw GeoJSON immutably to disk for scientific provenance."""
        now_str = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        filename = f"{tag}_{now_str}.json"
        target_path = settings.RAW_DATA_DIR / filename
        with open(target_path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        logger.info(f"Saved immutable raw data artifact: {target_path}")
        return target_path

    def parse_features(
        self, features: List[Dict[str, Any]]
    ) -> Tuple[List[EarthquakeCreate], List[Dict[str, Any]]]:
        """Validate and parse GeoJSON feature items into canonical schema."""
        valid_records: List[EarthquakeCreate] = []
        invalid_records: List[Dict[str, Any]] = []

        for feat in features:
            try:
                event_id = feat.get("id")
                props = feat.get("properties", {})
                geom = feat.get("geometry", {})
                coords = geom.get("coordinates", [])

                if not event_id or len(coords) < 3:
                    invalid_records.append({"feat_id": event_id, "error": "Missing ID or coordinates"})
                    continue

                lon, lat, depth = coords[0], coords[1], coords[2]
                mag = props.get("mag")
                if mag is None:
                    # Earthquakes without assigned magnitude are skipped for ML modeling
                    invalid_records.append({"feat_id": event_id, "error": "Missing magnitude value"})
                    continue

                record = EarthquakeCreate(
                    event_id=str(event_id),
                    timestamp_utc=props.get("time"),
                    latitude=float(lat),
                    longitude=float(lon),
                    depth_km=float(depth) if depth is not None else 0.0,
                    magnitude=float(mag),
                    magnitude_type=props.get("magType"),
                    place=props.get("place"),
                    status=props.get("status"),
                    source=props.get("net") or "usgs",
                    event_url=props.get("url"),
                )
                valid_records.append(record)
            except Exception as e:
                invalid_records.append({"feat_id": feat.get("id"), "error": str(e)})

        return valid_records, invalid_records

    def ingest_records(self, valid_records: List[EarthquakeCreate]) -> Dict[str, int]:
        """Idempotent database upsert of validated earthquake records."""
        inserted = 0
        updated = 0
        skipped = 0

        for rec in valid_records:
            existing = (
                self.db.query(EarthquakeEvent)
                .filter(EarthquakeEvent.event_id == rec.event_id)
                .first()
            )
            if not existing:
                event_obj = EarthquakeEvent(
                    event_id=rec.event_id,
                    timestamp_utc=rec.timestamp_utc,
                    latitude=rec.latitude,
                    longitude=rec.longitude,
                    depth_km=rec.depth_km,
                    magnitude=rec.magnitude,
                    magnitude_type=rec.magnitude_type,
                    place=rec.place,
                    status=rec.status,
                    source=rec.source,
                    event_url=rec.event_url,
                )
                self.db.add(event_obj)
                inserted += 1
            else:
                # Update attributes if status or magnitude changed
                if existing.magnitude != rec.magnitude or existing.status != rec.status:
                    existing.magnitude = rec.magnitude
                    existing.status = rec.status
                    existing.depth_km = rec.depth_km
                    existing.updated_at_utc = datetime.now(timezone.utc)
                    updated += 1
                else:
                    skipped += 1

        self.db.commit()
        return {"inserted": inserted, "updated": updated, "skipped": skipped}

    async def run_pipeline(
        self,
        start_time: Optional[datetime] = None,
        end_time: Optional[datetime] = None,
        min_magnitude: Optional[float] = 2.5,
        min_lat: Optional[float] = None,
        max_lat: Optional[float] = None,
        min_lon: Optional[float] = None,
        max_lon: Optional[float] = None,
        updated_after: Optional[datetime] = None,
        limit: int = 2000,
    ) -> Dict[str, Any]:
        """Execute full ingestion pipeline: fetch -> raw store -> parse/validate -> stage."""
        geojson_data = await self.client.fetch_geojson(
            start_time=start_time,
            end_time=end_time,
            min_magnitude=min_magnitude,
            min_lat=min_lat,
            max_lat=max_lat,
            min_lon=min_lon,
            max_lon=max_lon,
            updated_after=updated_after,
            limit=limit,
        )

        raw_path = self.save_raw_geojson(geojson_data)
        features = geojson_data.get("features", [])
        valid_records, invalid_records = self.parse_features(features)

        counts = self.ingest_records(valid_records)

        logger.info(
            f"Ingestion summary: total={len(features)}, valid={len(valid_records)}, "
            f"invalid={len(invalid_records)}, inserted={counts['inserted']}, "
            f"updated={counts['updated']}, skipped={counts['skipped']}"
        )

        return {
            "total_fetched": len(features),
            "valid_records": len(valid_records),
            "invalid_records": len(invalid_records),
            "inserted": counts["inserted"],
            "updated": counts["updated"],
            "skipped": counts["skipped"],
            "raw_artifact": str(raw_path),
            "invalid_details": invalid_records[:10],
        }
