# Phase 24 — Deployment

## MVP deployment
Docker Compose on a Linux server or cloud VM.

## Services
`frontend, backend, postgres-postgis, scheduler/worker, redis (if needed), mlflow (optional), nginx (optional)`.

## Production
HTTPS, secure secrets, database backups, health checks, resource limits, logs, monitoring, CORS and rate limiting.

## Own-server guidance
An 8 GB RAM dual-core/512 GB SSD server can host the MVP if traffic and inference are modest. Heavy waveform/deep-learning training should be done offline on a stronger CPU/GPU machine; deploy inference artifacts to the server.

## Acceptance
Clean deployment works; backup/restore is tested; secrets are absent from Git; public access uses HTTPS.
