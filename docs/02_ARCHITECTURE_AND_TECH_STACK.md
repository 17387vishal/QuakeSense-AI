# QuakeSense AI — System Architecture & Technology Stack
**Phase 02: Architectural Decisions & Tech Stack Specification**

---

## 1. High-Level Architecture

The QuakeSense AI architecture decouples ingestion, persistence, feature calculation, model training/inference, and user interaction.

```mermaid
flowchart TD
    subgraph Data Layer
        USGS["USGS ComCat API (GeoJSON)"] --> IngestionWorker["Ingestion Engine (httpx + tenacity)"]
        IngestionWorker --> RawStorage["data/raw/ (Immutable JSON / Checksums)"]
        IngestionWorker --> DB[("PostgreSQL 16 + PostGIS / SQLite Staging")]
    end

    subgraph Feature & ML Engine
        DB --> GridService["Spatial Gridding & Regional Partitioner"]
        GridService --> FeatureEngine["Time-Aware Feature Pipeline (pandas, NumPy, SciPy)"]
        FeatureEngine --> DatasetStore["data/processed/ (Versioned Features & Targets)"]
        DatasetStore --> TrainPipeline["Training & Backtesting Engine (XGBoost, Sklearn, PyTorch)"]
        TrainPipeline --> ModelRegistry["ml/models/ (Joblib / Torch Artifacts & Metadata)"]
    end

    subgraph Serving & Risk Engine
        ModelRegistry --> RiskEngine["AI Risk Engine & Inference Service"]
        FeatureEngine --> RiskEngine
        RiskEngine --> SHAPService["Explainable AI (TreeSHAP)"]
        RiskEngine --> APIRouters["FastAPI REST & WebSocket Endpoints"]
    end

    subgraph Presentation Layer
        APIRouters --> WebUI["React + TypeScript + Vite Dashboard"]
        WebUI --> MapComponent["Interactive Seismic Map (Leaflet / MapLibre)"]
        WebUI --> RiskCharts["Regional Risk & Trend Visualizers (Recharts)"]
    end
```

---

## 2. Technology Stack Selection & Rationales

| Layer | Selected Tech | Version / Standard | Technical Justification |
| :--- | :--- | :--- | :--- |
| **Language** | Python | 3.12+ | Universal ecosystem support for geospatial, scientific computation, and modern ML frameworks. |
| **API Framework** | FastAPI | 0.115+ | High-throughput asynchronous performance, native Pydantic v2 schemas, automated OpenAPI documentation. |
| **Validation & Schema** | Pydantic | 2.9+ | High-performance C-core validation with strict typing for seismic coordinates, magnitudes, and timestamps. |
| **ORM / Data Access** | SQLAlchemy + GeoAlchemy2 | 2.0+ | Modern async/sync query construction, strict relational typing, native PostGIS spatial operators. |
| **Database** | PostgreSQL + PostGIS | Postgres 16, PostGIS 3.4 | Gold standard for geospatial indexing (R-Tree / GiST), distance queries, and geographic clustering. Fallback SQLite engine for standalone unit tests. |
| **Ingestion Client** | HTTPX + Tenacity | Latest | Async HTTP/2 client with configurable exponential backoff and jitter for resilient external API integration. |
| **Machine Learning** | Scikit-Learn + XGBoost | Latest | Optimized tree boosting for tabular spatiotemporal risk estimation with calibrated probabilities. |
| **Deep Learning** | PyTorch | 2.x | Sequence modeling (LSTM / GRU) for temporal earthquake event series. |
| **Explainability** | SHAP | 0.45+ | Game-theoretic feature attributions via TreeSHAP to verify seismological plausibility. |
| **Frontend Framework** | React + TypeScript + Vite | React 18/19, Vite 6 | Rapid compilation, strong type safety across API contracts, dynamic client-side state management. |
| **Styling & Design** | Tailwind CSS / Modern CSS Tokens | Modern glassmorphism & dark palette | Premium dark-mode aesthetic with seismic color tokens (amber/rose/emerald risk gradients). |
| **Mapping** | Leaflet / React-Leaflet | Latest | Responsive tile-based geospatial rendering of earthquake epicenters, depth clusters, and risk polygons. |
| **Testing** | Pytest + Pytest-Asyncio | Latest | Comprehensive unit and integration test coverage across pipelines, math formulas, and endpoints. |

---

## 3. Data Integrity & Scientific Safety Principles

1. **Strict Temporal Causality:** Feature vectors at time index $t$ are derived exclusively from events where $t_{\text{event}} \le t$.
2. **Deterministic Versioning:** Every generated prediction artifact logs:
   - `prediction_id` (UUIDv4)
   - `model_name` and `model_version`
   - `feature_set_version`
   - `region_id` and `grid_cell_id`
   - `generated_at_utc`
   - Mandatory research disclaimer.
3. **Immutability of Source Data:** Raw GeoJSON records downloaded from USGS remain unaltered in `data/raw/` with ingestion logs.
