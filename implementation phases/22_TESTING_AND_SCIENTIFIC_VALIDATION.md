# Phase 22 — Testing and Scientific Validation

## Software tests
Backend unit/integration/API/database; frontend component/integration/E2E; ML feature leakage, target generation, artifact loading and deterministic inference.

## Scientific validation
Chronological holdout, walk-forward evaluation, region-wise evaluation, calibration, class-imbalance analysis, sensitivity analysis.

## Mandatory leakage tests
1. No feature uses events after prediction time.
2. Test period never affects model selection.
3. Scalers fit training data only.
4. Hyperparameters are not tuned on final test data.
5. Duplicate ingestion is idempotent.

## Acceptance
CI passes and a scientific validation report is generated.
