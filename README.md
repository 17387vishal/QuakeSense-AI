# QuakeSense AI
**AI-Based Regional Seismic Activity and Risk Estimation System**

> [!IMPORTANT]
> **Mandatory Scientific Safety & Research Notice:**  
> *AI-generated research estimate - not an official earthquake warning.*  
> This system is designed for academic research, probabilistic hazard assessment, and regional spatiotemporal seismicity pattern estimation. It does not predict deterministic earthquake occurrence.

---

## Architecture Overview

```mermaid
flowchart LR
    USGS["USGS ComCat API"] --> Ingestion["Ingestion Engine (httpx + tenacity)"]
    Ingestion --> Raw["data/raw/ (Immutable GeoJSON)"]
    Ingestion --> DB[("PostgreSQL 16 + PostGIS / SQLite")]
    DB --> Cleaning["Cleaner & Validator (ml/data/cleaner.py)"]
    Cleaning --> Grids["Spatial Gridding (ml/features/grid.py)"]
    Grids --> Features["Time-Aware Features (ml/features/builder.py)"]
    Features --> Models["Baselines & XGBoost (ml/training/)"]
    Models --> Serving["FastAPI Backend (backend/app/)"]
    Serving --> UI["React + TypeScript Dashboard (frontend/)"]
```

---

## Implemented Phases (Master MVP Milestone: Phases 01–12)

- [x] **Phase 01:** Requirements Definition & SRS ([docs/01_REQUIREMENTS_SPECIFICATION.md](file:///d:/QuakeSense%20AI/docs/01_REQUIREMENTS_SPECIFICATION.md))
- [x] **Phase 02:** System Architecture & Tech Stack ([docs/02_ARCHITECTURE_AND_TECH_STACK.md](file:///d:/QuakeSense%20AI/docs/02_ARCHITECTURE_AND_TECH_STACK.md))
- [x] **Phase 03:** Repository, Python 3.12, Docker Compose, FastAPI Skeleton, React Scaffolding ([reports/PHASE_03_REPORT.md](file:///d:/QuakeSense%20AI/reports/PHASE_03_REPORT.md))
- [x] **Phase 04:** Data Ingestion & Live USGS ComCat API Integration ([reports/PHASE_04_REPORT.md](file:///d:/QuakeSense%20AI/reports/PHASE_04_REPORT.md))
- [x] **Phase 05:** PostgreSQL/PostGIS Database Architecture with Alembic Migrations ([reports/PHASE_05_REPORT.md](file:///d:/QuakeSense%20AI/reports/PHASE_05_REPORT.md))
- [x] **Phase 06:** Data Cleaning, Physical Validation, and Deduplication ([reports/PHASE_06_REPORT.md](file:///d:/QuakeSense%20AI/reports/PHASE_06_REPORT.md), [reports/DATA_QUALITY_REPORT.md](file:///d:/QuakeSense%20AI/reports/DATA_QUALITY_REPORT.md))
- [x] **Phase 07:** Exploratory Data Analysis & Gutenberg-Richter Profiling ([reports/PHASE_07_REPORT.md](file:///d:/QuakeSense%20AI/reports/PHASE_07_REPORT.md), [reports/EDA_REPORT.md](file:///d:/QuakeSense%20AI/reports/EDA_REPORT.md))
- [x] **Phase 08:** Spatial Gridding, Moore Neighborhood Graph, and Region Mapping ([reports/PHASE_08_REPORT.md](file:///d:/QuakeSense%20AI/reports/PHASE_08_REPORT.md))
- [x] **Phase 09:** Leakage-Free Time-Aware Feature Engineering ([reports/PHASE_09_REPORT.md](file:///d:/QuakeSense%20AI/reports/PHASE_09_REPORT.md), [data/processed/feature_schema_v1.0.0.json](file:///d:/QuakeSense%20AI/data/processed/feature_schema_v1.0.0.json))
- [x] **Phase 10:** Target Definition & Chronological Dataset Partitioning ([reports/PHASE_10_REPORT.md](file:///d:/QuakeSense%20AI/reports/PHASE_10_REPORT.md))
- [x] **Phase 11:** Baseline Machine Learning Suite (Poisson, Logistic, Trees, Random Forest) ([reports/PHASE_11_REPORT.md](file:///d:/QuakeSense%20AI/reports/PHASE_11_REPORT.md))
- [x] **Phase 12:** Primary XGBoost Regional Risk Classifier ([reports/PHASE_12_REPORT.md](file:///d:/QuakeSense%20AI/reports/PHASE_12_REPORT.md), [reports/MODEL_BENCHMARK_REPORT.md](file:///d:/QuakeSense%20AI/reports/MODEL_BENCHMARK_REPORT.md))

---

## Quickstart & Local Execution

### 1. Python Virtual Environment
```bash
# Activate virtual environment
.venv\Scripts\activate

# Run full automated test suite (27 tests across all modules)
pytest
```

### 2. Run CLI Pipelines
```bash
# Ingest live USGS earthquake events (last 14 days)
python scripts/ingest_earthquakes.py --days 14 --min-magnitude 3.5

# Clean and validate raw catalog
python scripts/clean_data.py

# Train baseline and XGBoost models
python scripts/train_models.py
```

### 3. Start Backend & Serving Dashboard
```bash
# Start FastAPI backend (serves both API and the built Frontend Dashboard)
uvicorn backend.app.main:app --reload --port 8000
```
- **Web UI & Analytics Dashboard:** [http://localhost:8000/dashboard](http://localhost:8000/dashboard)
- **Interactive OpenAPI/Swagger:** [http://localhost:8000/docs](http://localhost:8000/docs)
- **API Status & Health Check:** [http://localhost:8000/](http://localhost:8000/)

### 4. Optional: Frontend Hot-Reload Development Server
```bash
cd frontend
npm run dev
```
Accessible at: [http://localhost:5173](http://localhost:5173) (automatically proxies `/api` requests to backend at `8000`).

---

## Interactive Dashboard & Analytics Suite

The user view and analytics dashboard features 5 core operational views:
1. **Interactive Global Seismic Map:**
   - Real-time Leaflet map rendering magnitude-scaled colored epicenters ($M3.0$ to $M6.5+$).
   - Event depth badges, precise UTC timestamps, focal depth, and geocoded locations.
   - Interactive zoom-and-pan flyTo triggers.
2. **Seismological Analytics View:**
   - **Gutenberg-Richter Log-Linear Analysis:** Empirical $\log_{10} N = a - bM$ regression and Aki (1965) Maximum Likelihood Estimation of the $b$-value.
   - **Depth Stratification:** Shallow ($<70\text{ km}$), Intermediate ($70\text{--}300\text{ km}$), and Deep ($>300\text{ km}$) seismicity fractions.
   - **Temporal Activity Timeline:** Daily event frequency and peak energy discharge tracker.
3. **AI Regional Risk Engine:**
   - Calibrated 7-day conditional occurrence probabilities ($M \ge 4.5$) for monitored tectonic zones (California San Andreas Fault, Japan Honshu, Cascadia Subduction Zone).
   - Top SHAP feature drivers explaining every risk assessment.
4. **Model Benchmark & Explainability:**
   - Comparative evaluation across algorithms (Poisson baseline, Logistic Regression, Random Forest, XGBoost) on Test ROC-AUC, Brier score, Precision, and Recall.
   - Feature importance rankings across spatiotemporal feature sets.
5. **Event Catalog & Ingestion Trigger:**
   - Live queryable event catalog with magnitude thresholds, depth filtering, and search.
   - One-click trigger button to ingest the latest live USGS ComCat events into the database.
   - Persistent mandatory academic disclaimer across all views.

