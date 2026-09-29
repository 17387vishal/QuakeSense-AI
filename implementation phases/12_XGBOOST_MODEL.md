# Phase 12 — XGBoost Regional Risk Model

## Goal
Build the primary tabular classifier.

## Inputs
Versioned features from Phase 09 and target from Phase 10.

## Tuning
`n_estimators, max_depth, learning_rate, subsample, colsample_bytree, min_child_weight` with validation-only tuning and early stopping.

## Outputs
Model artifact, feature list, metrics, model version, feature importance.

## Acceptance
XGBoost is evaluated against baselines using the same chronological test set; no leakage; artifact reload works.
