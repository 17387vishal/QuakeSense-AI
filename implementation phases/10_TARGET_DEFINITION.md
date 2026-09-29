# Phase 10 — Prediction Target

## Recommended MVP task
For each region/grid cell at time T, predict whether an earthquake meeting a configurable magnitude threshold occurs during the next forecast window.

Example: previous 24h features → next 24h target; configurable threshold such as M≥4.0.

## Store
`prediction_time, forecast_start, forecast_end, region/grid, threshold, target, target_definition_version`.

## Rules
Test time boundaries; do not label from future information beyond the forecast definition; measure class imbalance; prefer class weights before synthetic oversampling.

## Acceptance
Target generation is deterministic, leakage-safe, documented and versioned.
