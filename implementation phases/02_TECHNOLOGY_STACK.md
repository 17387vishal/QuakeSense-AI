# Phase 02 — Recommended Technology Stack

## Backend
- Python 3.12+
- FastAPI + Pydantic v2
- SQLAlchemy 2.x + Alembic
- Uvicorn

## ML/Data
- NumPy, pandas, SciPy
- scikit-learn
- XGBoost
- PyTorch
- SHAP
- MLflow
- joblib

## Database
- PostgreSQL + PostGIS
- Redis optional

## Frontend
- React + TypeScript + Vite
- Tailwind CSS + shadcn/ui
- TanStack Query
- React Hook Form + Zod
- Recharts
- MapLibre GL JS or Leaflet

## Ingestion/Workers
- httpx + tenacity
- APScheduler for MVP; Celery + Redis if background workloads grow

## DevOps/testing
- Docker + Docker Compose
- Git/GitHub + GitHub Actions
- pytest/pytest-asyncio
- Vitest + React Testing Library
- Playwright
- Nginx optional

## Recommendation
Use **Python as the primary backend/ML language**. Do not use Go for the ML engine. Go can be added later for high-throughput ingestion if needed. For an MVP, Python + FastAPI + PostGIS + XGBoost + React/TypeScript is the best balance of academic value, development speed, and maintainability.
