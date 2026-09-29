# Phase 05 — PostgreSQL/PostGIS

## Tables
`users, earthquake_events, regions, grid_cells, feature_snapshots, predictions, model_versions, training_runs, alerts, alert_events, system_logs`.

## Earthquake constraints
Unique source event ID; `timestamptz`; valid lat/lon; nullable scientific fields; PostGIS geography(Point,4326); source/provenance.

## Indexes
Spatial index on geometry; indexes on event time, magnitude, region/grid identifiers.

## Migrations
Use Alembic. Never manually change schema in deployment environments.

## Acceptance
Migrations work from empty DB; spatial queries work; invalid coordinates are rejected; test/seed data works.
