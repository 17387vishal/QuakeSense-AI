# Phase 09 — Feature Engineering

## Time windows
1h, 6h, 12h, 24h, 3d, 7d, 30d.

## Features
Activity: event count/rate/change/rolling count. Magnitude: max/mean/std/count above thresholds. Depth: mean/min/max/std. Spatial: local density, nearby events, distance to recent event, neighboring-cell activity.

## Critical leakage rule
At prediction time T, exclude every event after T. Features must be timestamped and versioned.

## Acceptance
Feature generation is reproducible; leakage tests pass; schema/version is stored.
