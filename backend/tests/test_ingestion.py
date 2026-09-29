import pytest
from datetime import datetime, timezone
from pathlib import Path
from sqlalchemy.orm import Session

from backend.app.db.init_db import init_database
from backend.app.db.session import SessionLocal
from backend.app.models.earthquake import EarthquakeEvent
from backend.app.services.ingestion import IngestionService, USGSClient


@pytest.fixture(scope="module")
def db_session():
    init_database()
    db = SessionLocal()
    db.query(EarthquakeEvent).filter(EarthquakeEvent.event_id.like("us7000test%")).delete()
    db.query(EarthquakeEvent).filter(EarthquakeEvent.event_id.like("us7000idempotent%")).delete()
    db.commit()
    yield db
    db.query(EarthquakeEvent).filter(EarthquakeEvent.event_id.like("us7000test%")).delete()
    db.query(EarthquakeEvent).filter(EarthquakeEvent.event_id.like("us7000idempotent%")).delete()
    db.commit()
    db.close()


def test_parse_valid_and_invalid_features(db_session: Session):
    service = IngestionService(db_session=db_session)

    mock_features = [
        {
            "id": "us7000test01",
            "properties": {
                "mag": 4.5,
                "place": "12km SSW of Big Pine, CA",
                "time": 1700000000000,  # epoch ms
                "status": "reviewed",
                "magType": "mw",
                "net": "us",
                "url": "https://earthquake.usgs.gov/earthquakes/eventpage/us7000test01",
            },
            "geometry": {
                "type": "Point",
                "coordinates": [-118.3, 37.1, 10.5],
            },
        },
        {
            # Invalid feature: Missing magnitude
            "id": "us7000test_nomag",
            "properties": {
                "mag": None,
                "place": "Invalid event",
                "time": 1700000000000,
            },
            "geometry": {
                "type": "Point",
                "coordinates": [-118.0, 37.0, 5.0],
            },
        },
        {
            # Invalid feature: Coordinate latitude out of range
            "id": "us7000test_badcoord",
            "properties": {
                "mag": 3.2,
                "time": 1700000000000,
            },
            "geometry": {
                "type": "Point",
                "coordinates": [-118.0, 195.0, 5.0],  # 195 > 90
            },
        },
    ]

    valid, invalid = service.parse_features(mock_features)

    assert len(valid) == 1
    assert len(invalid) == 2

    v0 = valid[0]
    assert v0.event_id == "us7000test01"
    assert v0.magnitude == 4.5
    assert v0.latitude == 37.1
    assert v0.longitude == -118.3
    assert v0.depth_km == 10.5
    assert v0.timestamp_utc.tzinfo == timezone.utc


def test_idempotent_ingestion(db_session: Session):
    service = IngestionService(db_session=db_session)

    mock_features = [
        {
            "id": "us7000idempotent_event",
            "properties": {
                "mag": 5.1,
                "place": "Central Mid-Atlantic Ridge",
                "time": 1705000000000,
                "status": "reviewed",
                "magType": "mww",
                "net": "us",
                "url": "https://earthquake.usgs.gov/event/test",
            },
            "geometry": {
                "type": "Point",
                "coordinates": [-34.2, 0.5, 10.0],
            },
        }
    ]

    valid, _ = service.parse_features(mock_features)

    # First ingestion -> should insert
    counts_1 = service.ingest_records(valid)
    assert counts_1["inserted"] == 1

    # Second ingestion of the same record -> should skip or update, NEVER duplicate
    counts_2 = service.ingest_records(valid)
    assert counts_2["inserted"] == 0
    assert counts_2["skipped"] == 1

    # Verify database has exactly 1 row
    rows = (
        db_session.query(EarthquakeEvent)
        .filter(EarthquakeEvent.event_id == "us7000idempotent_event")
        .all()
    )
    assert len(rows) == 1
    assert rows[0].magnitude == 5.1


def test_raw_geojson_persistence(db_session: Session):
    service = IngestionService(db_session=db_session)
    mock_payload = {"type": "FeatureCollection", "features": []}

    path = service.save_raw_geojson(mock_payload, tag="test_run")
    assert path.exists()
    assert path.stat().st_size > 0
    # Clean up test artifact
    path.unlink()
