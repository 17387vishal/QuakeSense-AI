# Phase 16 — Unified AI Risk Engine

## Inputs
XGBoost probability, LSTM probability, anomaly score, current activity metrics, optional detected-event signals.

## Ensemble
Use configurable weighted probabilities or calibrated stacking. Do not blindly average without documenting the method.

## Output
```json
{
  "region_id": "...",
  "prediction_time": "...",
  "risk_score": 0.0,
  "risk_level": "LOW|MEDIUM|HIGH",
  "anomaly_status": "NORMAL|ELEVATED|ANOMALY",
  "model_version": "...",
  "feature_version": "...",
  "explanation_id": "..."
}
```

## Acceptance
Deterministic output for identical inputs/version; version metadata always recorded; thresholds and ensemble are documented.
