# Earthquake AI — Antigravity Agent Master Instructions

## Project
AI-Based Earthquake Prediction and Regional Seismic Risk Estimation System.

## Scientific safety/accuracy
This is an academic/research system. Do NOT claim deterministic prediction of the exact time, location, and magnitude of a future earthquake. The MVP estimates regional seismic activity/risk from historical and recent data. Every user-facing result must say: **AI-generated research estimate — not an official earthquake warning.**

## Agent rules
1. Implement phases in numerical order; do not skip acceptance criteria.
2. Never invent metrics, data, papers, or scientific results.
3. Use chronological/time-aware validation. Never randomly shuffle the full time series for final evaluation.
4. Prevent leakage: features at time T may use only information available at or before T.
5. Keep raw data immutable; processed data is separate.
6. Version datasets, feature definitions, targets, models, and API schemas.
7. Keep secrets in `.env`; never commit secrets.
8. Use UTC internally.
9. Write tests for every production module.
10. Log prediction ID, model version, feature version, region, and prediction time.
11. Separate ML training/inference from API/UI code.
12. End every phase with `PHASE_REPORT.md`: implemented work, tests, limitations, next steps.

## Final architecture
Data source → ingestion → raw storage → validation → features → training/evaluation → model artifacts → inference → risk engine → FastAPI → PostgreSQL/PostGIS → React dashboard → alerts.

## MVP strategy
First build a catalog-based tabular/time-series MVP. Add raw waveform CNN/Transformer processing only after the catalog pipeline is stable.

## Definition of Done
Code + configuration + tests + local run instructions + documentation + acceptance criteria all pass.
