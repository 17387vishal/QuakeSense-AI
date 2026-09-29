"""001_initial_schema

Revision ID: 001_initial_schema
Revises: 
Create Date: 2026-09-29 14:48:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '001_initial_schema'
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. users
    op.create_table(
        'users',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('email', sa.String(length=255), nullable=False),
        sa.Column('hashed_password', sa.String(length=255), nullable=False),
        sa.Column('role', sa.String(length=32), server_default='VIEWER', nullable=False),
        sa.Column('is_active', sa.Boolean(), server_default='1', nullable=False),
        sa.Column('created_at_utc', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_users_email', 'users', ['email'], unique=True)

    # 2. earthquake_events
    op.create_table(
        'earthquake_events',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('event_id', sa.String(length=64), nullable=False),
        sa.Column('timestamp_utc', sa.DateTime(timezone=True), nullable=False),
        sa.Column('latitude', sa.Float(), nullable=False),
        sa.Column('longitude', sa.Float(), nullable=False),
        sa.Column('depth_km', sa.Float(), nullable=False),
        sa.Column('magnitude', sa.Float(), nullable=False),
        sa.Column('magnitude_type', sa.String(length=32), nullable=True),
        sa.Column('place', sa.String(length=255), nullable=True),
        sa.Column('status', sa.String(length=32), nullable=True),
        sa.Column('source', sa.String(length=32), server_default='usgs', nullable=False),
        sa.Column('event_url', sa.String(length=512), nullable=True),
        sa.Column('created_at_utc', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at_utc', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_earthquake_events_event_id', 'earthquake_events', ['event_id'], unique=True)
    op.create_index('ix_earthquake_events_timestamp_utc', 'earthquake_events', ['timestamp_utc'], unique=False)
    op.create_index('ix_earthquake_events_latitude', 'earthquake_events', ['latitude'], unique=False)
    op.create_index('ix_earthquake_events_longitude', 'earthquake_events', ['longitude'], unique=False)
    op.create_index('ix_earthquake_events_magnitude', 'earthquake_events', ['magnitude'], unique=False)
    op.create_index('idx_eq_time_mag', 'earthquake_events', ['timestamp_utc', 'magnitude'], unique=False)
    op.create_index('idx_eq_lat_lon', 'earthquake_events', ['latitude', 'longitude'], unique=False)

    # 3. regions
    op.create_table(
        'regions',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('name', sa.String(length=128), nullable=False),
        sa.Column('code', sa.String(length=32), nullable=False),
        sa.Column('min_lat', sa.Float(), nullable=False),
        sa.Column('max_lat', sa.Float(), nullable=False),
        sa.Column('min_lon', sa.Float(), nullable=False),
        sa.Column('max_lon', sa.Float(), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('created_at_utc', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_regions_name', 'regions', ['name'], unique=True)
    op.create_index('ix_regions_code', 'regions', ['code'], unique=True)

    # 4. grid_cells
    op.create_table(
        'grid_cells',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('cell_id', sa.String(length=64), nullable=False),
        sa.Column('region_code', sa.String(length=32), nullable=False),
        sa.Column('center_lat', sa.Float(), nullable=False),
        sa.Column('center_lon', sa.Float(), nullable=False),
        sa.Column('min_lat', sa.Float(), nullable=False),
        sa.Column('max_lat', sa.Float(), nullable=False),
        sa.Column('min_lon', sa.Float(), nullable=False),
        sa.Column('max_lon', sa.Float(), nullable=False),
        sa.Column('created_at_utc', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['region_code'], ['regions.code'], name='fk_grid_cells_region_code'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_grid_cells_cell_id', 'grid_cells', ['cell_id'], unique=True)
    op.create_index('ix_grid_cells_region_code', 'grid_cells', ['region_code'], unique=False)

    # 5. feature_snapshots
    op.create_table(
        'feature_snapshots',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('snapshot_id', sa.String(length=64), nullable=False),
        sa.Column('cell_id', sa.String(length=64), nullable=False),
        sa.Column('region_code', sa.String(length=32), nullable=False),
        sa.Column('timestamp_utc', sa.DateTime(timezone=True), nullable=False),
        sa.Column('features_json', sa.Text(), nullable=False),
        sa.Column('created_at_utc', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_feature_snapshots_snapshot_id', 'feature_snapshots', ['snapshot_id'], unique=True)
    op.create_index('ix_feature_snapshots_cell_id', 'feature_snapshots', ['cell_id'], unique=False)
    op.create_index('ix_feature_snapshots_region_code', 'feature_snapshots', ['region_code'], unique=False)
    op.create_index('ix_feature_snapshots_timestamp_utc', 'feature_snapshots', ['timestamp_utc'], unique=False)
    op.create_index('idx_feat_cell_time', 'feature_snapshots', ['cell_id', 'timestamp_utc'], unique=False)

    # 6. model_versions
    op.create_table(
        'model_versions',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('name', sa.String(length=64), nullable=False),
        sa.Column('version', sa.String(length=32), nullable=False),
        sa.Column('model_type', sa.String(length=64), nullable=False),
        sa.Column('metrics_json', sa.Text(), nullable=True),
        sa.Column('artifact_path', sa.String(length=255), nullable=False),
        sa.Column('is_active', sa.Boolean(), server_default='0', nullable=False),
        sa.Column('created_at_utc', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('idx_model_name_ver', 'model_versions', ['name', 'version'], unique=True)

    # 7. training_runs
    op.create_table(
        'training_runs',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('run_id', sa.String(length=64), nullable=False),
        sa.Column('model_name', sa.String(length=64), nullable=False),
        sa.Column('dataset_version', sa.String(length=64), nullable=False),
        sa.Column('hyperparameters_json', sa.Text(), nullable=True),
        sa.Column('metrics_json', sa.Text(), nullable=True),
        sa.Column('status', sa.String(length=32), server_default='COMPLETED', nullable=False),
        sa.Column('created_at_utc', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_training_runs_run_id', 'training_runs', ['run_id'], unique=True)

    # 8. predictions
    op.create_table(
        'predictions',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('prediction_id', sa.String(length=64), nullable=False),
        sa.Column('region_code', sa.String(length=32), nullable=False),
        sa.Column('cell_id', sa.String(length=64), nullable=True),
        sa.Column('model_name', sa.String(length=64), nullable=False),
        sa.Column('model_version', sa.String(length=32), nullable=False),
        sa.Column('target_horizon_days', sa.Integer(), server_default='7', nullable=False),
        sa.Column('risk_score', sa.Float(), nullable=False),
        sa.Column('risk_level', sa.String(length=16), nullable=False),
        sa.Column('predicted_magnitude_max', sa.Float(), nullable=True),
        sa.Column('generated_at_utc', sa.DateTime(timezone=True), nullable=False),
        sa.Column('disclaimer', sa.String(length=255), nullable=False),
        sa.Column('metadata_json', sa.Text(), nullable=True),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_predictions_prediction_id', 'predictions', ['prediction_id'], unique=True)
    op.create_index('ix_predictions_region_code', 'predictions', ['region_code'], unique=False)
    op.create_index('ix_predictions_cell_id', 'predictions', ['cell_id'], unique=False)
    op.create_index('ix_predictions_generated_at_utc', 'predictions', ['generated_at_utc'], unique=False)

    # 9. alerts
    op.create_table(
        'alerts',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=True),
        sa.Column('region_code', sa.String(length=32), nullable=False),
        sa.Column('min_risk_threshold', sa.Float(), server_default='0.7', nullable=False),
        sa.Column('min_magnitude', sa.Float(), server_default='4.5', nullable=False),
        sa.Column('is_active', sa.Boolean(), server_default='1', nullable=False),
        sa.Column('created_at_utc', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], name='fk_alerts_user_id'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_alerts_region_code', 'alerts', ['region_code'], unique=False)

    # 10. alert_events
    op.create_table(
        'alert_events',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('alert_id', sa.Integer(), nullable=False),
        sa.Column('prediction_id', sa.String(length=64), nullable=False),
        sa.Column('triggered_at_utc', sa.DateTime(timezone=True), nullable=False),
        sa.Column('risk_score', sa.Float(), nullable=False),
        sa.Column('message', sa.Text(), nullable=False),
        sa.Column('delivered', sa.Boolean(), server_default='0', nullable=False),
        sa.ForeignKeyConstraint(['alert_id'], ['alerts.id'], name='fk_alert_events_alert_id'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_alert_events_prediction_id', 'alert_events', ['prediction_id'], unique=False)

    # 11. system_logs
    op.create_table(
        'system_logs',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('level', sa.String(length=16), nullable=False),
        sa.Column('component', sa.String(length=64), nullable=False),
        sa.Column('message', sa.Text(), nullable=False),
        sa.Column('created_at_utc', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id')
    )


def downgrade() -> None:
    op.drop_table('system_logs')
    op.drop_table('alert_events')
    op.drop_table('alerts')
    op.drop_table('predictions')
    op.drop_table('training_runs')
    op.drop_table('model_versions')
    op.drop_table('feature_snapshots')
    op.drop_table('grid_cells')
    op.drop_table('regions')
    op.drop_table('earthquake_events')
    op.drop_table('users')
