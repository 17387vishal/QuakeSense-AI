# Phase 03 — Repository and Environment

## Structure
```text
earthquake-ai/
├── backend/app/{api,core,db,models,schemas,services,workers}/
├── backend/tests/
├── frontend/
├── ml/{data,features,models,training,evaluation,inference}/
├── data/{raw,interim,processed}/
├── database/migrations/
├── scripts/
├── docs/
├── tests/
├── docker-compose.yml
├── .env.example
├── .gitignore
└── README.md
```

## Tasks
Create Python environment, install dependencies, create React TypeScript app, start PostgreSQL/PostGIS with Docker Compose, configure environment variables, formatting/linting, and CI.

## Acceptance
Backend health endpoint, frontend startup, database startup, test command and CI skeleton all work.
