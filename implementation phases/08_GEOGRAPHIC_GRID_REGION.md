# Phase 08 — Geographic Grid and Regions

## Goal
Map events into named regions and a configurable latitude/longitude grid.

## Grid entity
`grid_id, geometry, centroid, bounds, region_id`.

## Per-cell features
Event count, max/mean magnitude, magnitude variance, depth statistics, recent activity rate and neighboring-cell activity.

## Requirements
Deterministic grid generation, indexed spatial queries, exactly one cell for supported points, map-ready geometry.

## Acceptance
Spatial assignment and map rendering work and are covered by tests.
