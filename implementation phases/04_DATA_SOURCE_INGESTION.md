# Phase 04 — Earthquake Data Collection

## Primary MVP source
Use the **USGS earthquake catalog/API** for historical and incremental event data.

## Canonical fields
`event_id, timestamp_utc, latitude, longitude, depth_km, magnitude, magnitude_type, place, status, source, event_url`.

## Pipeline
Source API → HTTP client → validation → deduplication → raw JSON/CSV/provenance → database staging.

## Requirements
Date-range import; incremental cursor/watermark; retry/backoff; rate limiting; provenance; UTC; invalid-record logging.

## Acceptance
Historical and incremental ingestion work, duplicates are idempotent, provenance is retained, and failures are logged/retried.
