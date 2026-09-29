import pytest
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from backend.app.db.init_db import init_database
from backend.app.db.session import SessionLocal
from backend.app.models.earthquake import (
    EarthquakeEvent,
    Region,
    GridCell,
    ModelVersion,
    PredictionRecord,
)


@pytest.fixture(scope="module")
def db_session():
    init_database()
    db = SessionLocal()
    # Clean up any residual test records from prior runs
    db.query(EarthquakeEvent).filter(EarthquakeEvent.event_id.like("test_%")).delete()
    db.query(GridCell).filter(GridCell.cell_id.like("test_%")).delete()
    db.query(ModelVersion).filter(ModelVersion.name == "xgboost_saf_classifier").delete()
    db.commit()
    yield db
    # Teardown cleanup
    db.query(EarthquakeEvent).filter(EarthquakeEvent.event_id.like("test_%")).delete()
    db.query(GridCell).filter(GridCell.cell_id.like("test_%")).delete()
    db.query(ModelVersion).filter(ModelVersion.name == "xgboost_saf_classifier").delete()
    db.commit()
    db.close()


def test_spatial_bounding_box_query(db_session: Session):
    # Insert test events in California and Japan
    cal_event = EarthquakeEvent(
        event_id="test_cal_01",
        timestamp_utc=datetime(2026, 1, 1, 12, 0, tzinfo=timezone.utc),
        latitude=35.5,
        longitude=-119.0,
        depth_km=8.2,
        magnitude=4.2,
        place="California Test",
        source="test",
    )
    japan_event = EarthquakeEvent(
        event_id="test_japan_01",
        timestamp_utc=datetime(2026, 1, 1, 12, 0, tzinfo=timezone.utc),
        latitude=36.0,
        longitude=140.0,
        depth_km=30.0,
        magnitude=5.5,
        place="Japan Test",
        source="test",
    )
    db_session.add(cal_event)
    db_session.add(japan_event)
    db_session.commit()

    # Query California bounding box [32, 42] lat, [-125, -114] lon
    cal_results = (
        db_session.query(EarthquakeEvent)
        .filter(
            EarthquakeEvent.latitude >= 32.0,
            EarthquakeEvent.latitude <= 42.0,
            EarthquakeEvent.longitude >= -125.0,
            EarthquakeEvent.longitude <= -114.0,
        )
        .all()
    )
    cal_ids = [e.event_id for e in cal_results]
    assert "test_cal_01" in cal_ids
    assert "test_japan_01" not in cal_ids


def test_unique_event_constraint(db_session: Session):
    ev1 = EarthquakeEvent(
        event_id="test_unique_dup",
        timestamp_utc=datetime.now(timezone.utc),
        latitude=10.0,
        longitude=20.0,
        depth_km=5.0,
        magnitude=3.0,
    )
    db_session.add(ev1)
    db_session.commit()

    ev2 = EarthquakeEvent(
        event_id="test_unique_dup",
        timestamp_utc=datetime.now(timezone.utc),
        latitude=10.0,
        longitude=20.0,
        depth_km=5.0,
        magnitude=3.0,
    )
    db_session.add(ev2)
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_region_and_grid_cell_relationship(db_session: Session):
    region = db_session.query(Region).filter_by(code="california_saf").first()
    assert region is not None

    cell = GridCell(
        cell_id="test_cell_35.5_-119.0",
        region_code=region.code,
        center_lat=35.5,
        center_lon=-119.0,
        min_lat=35.0,
        max_lat=36.0,
        min_lon=-119.5,
        max_lon=-118.5,
    )
    db_session.add(cell)
    db_session.commit()

    retrieved = db_session.query(GridCell).filter_by(cell_id="test_cell_35.5_-119.0").first()
    assert retrieved is not None
    assert retrieved.region.code == "california_saf"


def test_model_versioning_audit(db_session: Session):
    mv = ModelVersion(
        name="xgboost_saf_classifier",
        version="v1.0.0",
        model_type="xgboost_classifier",
        metrics_json='{"auc_roc": 0.82, "f1": 0.74}',
        artifact_path="ml/models/artifacts/xgboost_saf_v1.joblib",
        is_active=True,
    )
    db_session.add(mv)
    db_session.commit()

    found = db_session.query(ModelVersion).filter_by(name="xgboost_saf_classifier", version="v1.0.0").first()
    assert found is not None
    assert found.is_active is True
