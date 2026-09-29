# QuakeSense AI — Software Requirements Specification (SRS)
**Phase 01: Requirements Definition**

---

> [!IMPORTANT]
> **Mandatory Scientific Safety & Disclaimer Notice:**
> QuakeSense AI is an academic and research system designed for regional seismic risk estimation, statistical pattern analysis, and probabilistic hazard assessment. **It does NOT claim deterministic prediction of the exact time, location, and magnitude of future earthquakes.** Every user-facing UI view, API response, and generated report must explicitly include the statement:
> *"AI-generated research estimate — not an official earthquake warning."*

---

## 1. System Vision & Objectives
QuakeSense AI bridges seismological data engineering with state-of-the-art machine learning. The goal is to provide seismologists, disaster risk planners, and researchers with:
1. Automated, reproducible ingestion of multi-source global and regional seismic catalogs (starting with USGS ComCat).
2. Spatiotemporal aggregation over defined geographic regions and equal-area or degree grid cells.
3. Leakage-free, chronological feature engineering capturing foreshock clusters, Gutenberg-Richter $b$-value shifts, Omori-style decay patterns, seismic energy release, and inter-event intervals.
4. Multi-horizon probabilistic risk estimation via machine learning (baseline statistical models, gradient-boosted decision trees, and sequence models).
5. Explainability frameworks (SHAP) attributing risk scores back to physical seismicity features.
6. Interactive visualization dashboards and verifiable scientific audit trails.

---

## 2. User Roles and Permissions

| Role | Identifier | Capabilities & Permissions |
| :--- | :--- | :--- |
| **Viewer** | `VIEWER` | Read-only access to historical earthquake catalogs, public regional risk dashboards, aggregated heatmaps, and research explanations. |
| **Analyst / Researcher** | `RESEARCHER` | All Viewer capabilities plus: running ad-hoc regional inference, running time-slice backtests, inspecting SHAP feature attributions, downloading feature sets, and configuring personal research threshold alerts. |
| **Administrator** | `ADMIN` | All Researcher capabilities plus: triggering data ingestion pipelines, managing database migrations, promoting model artifacts to active status, configuring system rate limits, and viewing system health telemetry. |

---

## 3. Functional Requirements (FR)

### 3.1 Data Ingestion & Storage
- **FR-1.1 (Catalog Ingestion):** Ingest historical and near-real-time seismic events from USGS API (GeoJSON summary & detail feeds).
- **FR-1.2 (Canonical Schema):** Enforce strict canonical representation:
  - `event_id` (Text, Unique Primary Key)
  - `timestamp_utc` (Timestamp with time zone in UTC)
  - `latitude` (Float, range $[-90.0, 90.0]$)
  - `longitude` (Float, range $[-180.0, 180.0]$)
  - `depth_km` (Float, depth $\ge -10.0\text{ km}$)
  - `magnitude` (Float, moment/body/surface magnitude)
  - `magnitude_type` (Text, e.g., 'mww', 'ml', 'mb')
  - `place` (Text descriptive location)
  - `status` (Text, e.g., 'automatic', 'reviewed')
  - `source` (Text, e.g., 'usgs')
  - `event_url` (Text link to official event page)
- **FR-1.3 (Immutability):** Raw ingested JSON files must remain immutable in `data/raw/` with cryptographic hash or date-stamped directory storage.
- **FR-1.4 (Incremental Watermarking):** Maintain an ingestion cursor (`last_updated_utc`) to prevent redundant full re-scrapes while preserving idempotency.

### 3.2 Spatiotemporal Partitioning & Grid Management
- **FR-2.1 (Geographic Regions):** Support named tectonic and administrative boundary polygons (e.g., California San Andreas Fault Zone, Japan Honshu subduction zone, Global test grids).
- **FR-2.2 (Discrete Spatial Grids):** Partition target regions into uniform spatial grid cells (e.g., $0.5^\circ \times 0.5^\circ$ or $1.0^\circ \times 1.0^\circ$ spatial bins) with unique cell IDs.
- **FR-2.3 (Temporal Windows):** Aggregate events into rolling temporal steps (e.g., daily $\Delta t = 1\text{ day}$ or weekly $\Delta t = 7\text{ days}$).

### 3.3 Leakage-Free Feature Engineering
- **FR-3.1 (Temporal Causality):** Any feature evaluated at forecast time $T_0$ must strictly use data where $\text{timestamp\_utc} \le T_0$.
- **FR-3.2 (Seismological Indicators):**
  - Event frequency counts over $k \in \{7, 14, 30, 90, 365\}$ days.
  - Maximum and mean magnitude in recent time windows.
  - Apparent seismic energy release: $\log_{10} E = 4.8 + 1.5 M$.
  - Gutenberg-Richter $b$-value estimation using Maximum Likelihood: $b = \frac{\log_{10}(e)}{\bar{M} - (M_c - \frac{\Delta M}{2})}$.
  - Time elapsed since the last event above magnitude threshold $M \ge 4.5$ and $M \ge 5.0$.
  - Spatial neighbor seismicity diffusion and clustering metrics.

### 3.4 Modeling & Target Formulation
- **FR-4.1 (Target Definitions):**
  - **Classification:** Probability of occurrence of at least one event with $M \ge M_{\text{target}}$ (e.g., $M \ge 5.0$) in spatial cell $C_i$ within forecast horizon $\Delta T \in \{7\text{ days}, 30\text{ days}\}$.
  - **Regression:** Estimated maximum expected magnitude $M_{\max}$ in cell $C_i$ over horizon $\Delta T$.
  - **Anomaly Detection:** Spatial/temporal seismicity rate deviation relative to historical baseline.
- **FR-4.2 (Validation Strictness):** Time-series split (rolling window / expanding window chronological validation). Zero random k-fold shuffling across time.

### 3.5 API & User Interface
- **FR-5.1 (REST API):** FastAPI backend exposing documented endpoints for health, catalog query, regional risk scores, feature inspections, and model metadata.
- **FR-5.2 (Research Dashboard):** React + TypeScript frontend with interactive mapping, temporal hazard timelines, seismic event drill-downs, and feature importance visualizers.

---

## 4. Non-Functional Requirements (NFR)

1. **Precision & Consistency:** All internal timestamps MUST be ISO-8601 UTC. Coordinates MUST follow WGS 84 (EPSG:4326).
2. **Deterministic Reproducibility:** Data splits, random seeds, and model hyperparameters must be version-controlled with tracking logs.
3. **Graceful Degradation:** The system must function in local development mode (e.g. SQLite/GeoJSON fallback) if PostgreSQL/PostGIS Docker service is starting or running in restricted local dev environments.
4. **Latency Requirements:** Pre-computed regional risk queries should return in $< 250\text{ ms}$; ad-hoc single-cell feature generation in $< 1.5\text{ s}$.

---

## 5. Scope Boundaries

### In Scope (MVP)
- USGS automated catalog ingestion & historical loading.
- PostgreSQL/PostGIS and local SQLite compatible schema.
- Data validation and automated quality checks (missingness, coordinate boundaries, deduplication).
- Spatiotemporal feature generation pipeline.
- Baseline statistical models (historical Poisson rate) + XGBoost risk classifier and regression.
- FastAPI REST endpoints + React dashboard with interactive map and risk cards.
- Automated tests covering ingestion, feature calculations, and API contracts.

### Out of Scope (MVP / Post-MVP Future Work)
- Real-time raw waveform P/S wave arrival picking via deep-learning (sac/mseed seismic sensor networks).
- Deterministic second-by-second Earthquake Early Warning (EEW) hardware integration.
- Public civil defense alert broadcast automation.
