# Phase 18 — FastAPI Backend

## API groups
`/api/v1/health`, `/auth`, `/earthquakes`, `/regions`, `/grid`, `/features`, `/predictions`, `/risk-map`, `/anomalies`, `/analytics`, `/models`, `/alerts`.

## Requirements
Pydantic schemas, OpenAPI, pagination/filtering, UTC, auth/RBAC, structured errors, request IDs, prediction audit records.

## Acceptance
Core endpoints are tested; OpenAPI is complete; protected endpoints reject unauthorized requests; prediction schema matches the versioned contract.
