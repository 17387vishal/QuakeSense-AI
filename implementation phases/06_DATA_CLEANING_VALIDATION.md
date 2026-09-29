# Phase 06 — Data Cleaning and Validation

## Rules
Normalize UTC timestamps; validate coordinates/depth/magnitude; deduplicate by source ID; explicitly handle missing values; quarantine suspicious records; preserve provenance.

## Outputs
`data/raw` remains immutable. Write validated/interim and processed outputs separately.

## Quality report
Counts, duplicates, missingness, invalid rows, date range, geographic extent, magnitude distribution.

## Acceptance
Same input → same output; raw data unchanged; validation report generated; tests cover duplicates, invalid coordinates, missing values and timestamps.
