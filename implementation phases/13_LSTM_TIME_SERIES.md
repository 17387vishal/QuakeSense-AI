# Phase 13 — LSTM Time-Series Model

## Goal
Model sequential regional activity.

## Input
Fixed sequences such as `[t-29 ... t] → next forecast window`.

## Model
PyTorch LSTM + dropout + dense output + sigmoid for classification.

## Requirements
Fit scalers on training data only; save scaler; early stopping; deterministic seeds where practical; compare against XGBoost on identical test periods.

## Acceptance
Sequence generation is leakage-safe; inference returns probability; results are logged.
