from datetime import datetime, timezone
from sqlalchemy import (
    Column,
    Integer,
    Float,
    String,
    DateTime,
    Text,
    Boolean,
    ForeignKey,
    Index,
)
from sqlalchemy.orm import relationship
from backend.app.db.session import Base
from backend.app.schemas.common import MANDATORY_DISCLAIMER


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, autoincrement=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(32), default="VIEWER", nullable=False)  # ADMIN, RESEARCHER, VIEWER
    is_active = Column(Boolean, default=True, nullable=False)
    created_at_utc = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    alerts = relationship("Alert", back_populates="user")


class EarthquakeEvent(Base):
    __tablename__ = "earthquake_events"

    id = Column(Integer, primary_key=True, autoincrement=True)
    event_id = Column(String(64), unique=True, nullable=False, index=True)
    timestamp_utc = Column(DateTime(timezone=True), nullable=False, index=True)
    latitude = Column(Float, nullable=False, index=True)
    longitude = Column(Float, nullable=False, index=True)
    depth_km = Column(Float, nullable=False)
    magnitude = Column(Float, nullable=False, index=True)
    magnitude_type = Column(String(32), nullable=True)
    place = Column(String(255), nullable=True)
    status = Column(String(32), nullable=True)
    source = Column(String(32), default="usgs", nullable=False)
    event_url = Column(String(512), nullable=True)
    created_at_utc = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at_utc = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    __table_args__ = (
        Index("idx_eq_time_mag", "timestamp_utc", "magnitude"),
        Index("idx_eq_lat_lon", "latitude", "longitude"),
    )


class Region(Base):
    __tablename__ = "regions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String(128), unique=True, nullable=False)
    code = Column(String(32), unique=True, nullable=False, index=True)
    min_lat = Column(Float, nullable=False)
    max_lat = Column(Float, nullable=False)
    min_lon = Column(Float, nullable=False)
    max_lon = Column(Float, nullable=False)
    description = Column(Text, nullable=True)
    created_at_utc = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    cells = relationship("GridCell", back_populates="region")


class GridCell(Base):
    __tablename__ = "grid_cells"

    id = Column(Integer, primary_key=True, autoincrement=True)
    cell_id = Column(String(64), unique=True, nullable=False, index=True)
    region_code = Column(String(32), ForeignKey("regions.code"), nullable=False, index=True)
    center_lat = Column(Float, nullable=False)
    center_lon = Column(Float, nullable=False)
    min_lat = Column(Float, nullable=False)
    max_lat = Column(Float, nullable=False)
    min_lon = Column(Float, nullable=False)
    max_lon = Column(Float, nullable=False)
    created_at_utc = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    region = relationship("Region", back_populates="cells")


class FeatureSnapshot(Base):
    __tablename__ = "feature_snapshots"

    id = Column(Integer, primary_key=True, autoincrement=True)
    snapshot_id = Column(String(64), unique=True, nullable=False, index=True)
    cell_id = Column(String(64), nullable=False, index=True)
    region_code = Column(String(32), nullable=False, index=True)
    timestamp_utc = Column(DateTime(timezone=True), nullable=False, index=True)
    features_json = Column(Text, nullable=False)  # JSON-serialized calculated features
    created_at_utc = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    __table_args__ = (
        Index("idx_feat_cell_time", "cell_id", "timestamp_utc"),
    )


class ModelVersion(Base):
    __tablename__ = "model_versions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String(64), nullable=False)
    version = Column(String(32), nullable=False)
    model_type = Column(String(64), nullable=False)  # e.g. 'xgboost_classifier', 'lstm'
    metrics_json = Column(Text, nullable=True)
    artifact_path = Column(String(255), nullable=False)
    is_active = Column(Boolean, default=False, nullable=False)
    created_at_utc = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    __table_args__ = (
        Index("idx_model_name_ver", "name", "version", unique=True),
    )


class TrainingRun(Base):
    __tablename__ = "training_runs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    run_id = Column(String(64), unique=True, nullable=False, index=True)
    model_name = Column(String(64), nullable=False)
    dataset_version = Column(String(64), nullable=False)
    hyperparameters_json = Column(Text, nullable=True)
    metrics_json = Column(Text, nullable=True)
    status = Column(String(32), default="COMPLETED", nullable=False)
    created_at_utc = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)


class PredictionRecord(Base):
    __tablename__ = "predictions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    prediction_id = Column(String(64), unique=True, nullable=False, index=True)
    region_code = Column(String(32), nullable=False, index=True)
    cell_id = Column(String(64), nullable=True, index=True)
    model_name = Column(String(64), nullable=False)
    model_version = Column(String(32), nullable=False)
    target_horizon_days = Column(Integer, default=7, nullable=False)
    risk_score = Column(Float, nullable=False)  # Calibrated probability [0.0, 1.0]
    risk_level = Column(String(16), nullable=False)  # LOW, MODERATE, HIGH, SEVERE
    predicted_magnitude_max = Column(Float, nullable=True)
    generated_at_utc = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False, index=True)
    disclaimer = Column(String(255), default=MANDATORY_DISCLAIMER, nullable=False)
    metadata_json = Column(Text, nullable=True)


class Alert(Base):
    __tablename__ = "alerts"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    region_code = Column(String(32), nullable=False, index=True)
    min_risk_threshold = Column(Float, default=0.7, nullable=False)
    min_magnitude = Column(Float, default=4.5, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at_utc = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    user = relationship("User", back_populates="alerts")
    events = relationship("AlertEvent", back_populates="alert")


class AlertEvent(Base):
    __tablename__ = "alert_events"

    id = Column(Integer, primary_key=True, autoincrement=True)
    alert_id = Column(Integer, ForeignKey("alerts.id"), nullable=False)
    prediction_id = Column(String(64), nullable=False, index=True)
    triggered_at_utc = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    risk_score = Column(Float, nullable=False)
    message = Column(Text, nullable=False)
    delivered = Column(Boolean, default=False, nullable=False)

    alert = relationship("Alert", back_populates="events")


class SystemLog(Base):
    __tablename__ = "system_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    level = Column(String(16), nullable=False)
    component = Column(String(64), nullable=False)
    message = Column(Text, nullable=False)
    created_at_utc = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
