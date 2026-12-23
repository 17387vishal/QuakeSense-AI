# ============================================================
# QuakeSense AI — Production Multi-Stage Dockerfile
# Stage 1: Build React frontend
# Stage 2: Python backend serving API + built SPA
# ============================================================

# --- Stage 1: Frontend build ---
FROM node:22-alpine AS frontend-build

WORKDIR /build
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ .
RUN npm run build

# --- Stage 2: Python backend ---
FROM python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app \
    ENVIRONMENT=production \
    DEBUG=False \
    LOG_LEVEL=INFO \
    DATABASE_URL=sqlite:///./data/quakesense_local.db \
    SQLITE_DATABASE_URL=sqlite:///./data/quakesense_local.db

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    gcc \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

COPY backend ./backend
COPY ml ./ml
COPY database ./database
COPY scripts ./scripts
COPY alembic.ini .
COPY pyproject.toml .

# Copy built frontend from stage 1
COPY --from=frontend-build /build/dist ./frontend/dist

# Create data directories
RUN mkdir -p data/raw data/interim data/processed ml/models/artifacts

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD curl -f http://localhost:8000/ || exit 1

CMD ["uvicorn", "backend.app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2"]
