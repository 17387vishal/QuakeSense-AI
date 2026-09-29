# Phase 15 — Seismic Activity Anomaly Detection

## MVP
Isolation Forest.

## Inputs
Event rate, recent count, magnitude distribution, activity change, local density, depth statistics.

## Outputs
`anomaly_score` and `NORMAL | ELEVATED | ANOMALY`.

## Rule
An anomaly means unusual observed activity relative to historical patterns. It is not automatically an earthquake prediction.

## Acceptance
Thresholds are configurable and historical backtesting is available.
