import pytest
from fastapi.testclient import TestClient
from backend.app.main import app
from backend.app.db.init_db import init_database


@pytest.fixture(scope="session", autouse=True)
def setup_db():
    init_database()


def test_analytics_overview():
    with TestClient(app) as client:
        resp = client.get("/api/analytics/overview")
        assert resp.status_code == 200
        data = resp.json()
        assert data["success"] is True
        assert "total_catalog_events" in data["data"]
        assert "events_24h" in data["data"]
        assert "max_magnitude" in data["data"]


def test_analytics_timeseries():
    with TestClient(app) as client:
        resp = client.get("/api/analytics/timeseries?days=14")
        assert resp.status_code == 200
        data = resp.json()
        assert data["success"] is True
        assert isinstance(data["data"], list)


def test_analytics_distributions():
    with TestClient(app) as client:
        resp = client.get("/api/analytics/distributions")
        assert resp.status_code == 200
        data = resp.json()
        assert data["success"] is True
        assert "magnitude_distribution" in data["data"]
        assert "depth_distribution" in data["data"]
        assert "gutenberg_richter" in data["data"]


def test_regional_risk():
    with TestClient(app) as client:
        resp = client.get("/api/risk/regional")
        assert resp.status_code == 200
        data = resp.json()
        assert data["success"] is True
        assert len(data["data"]) > 0
        r0 = data["data"][0]
        assert "region_code" in r0
        assert "risk_score" in r0
        assert "risk_level" in r0
        assert r0["risk_level"] in ["LOW", "MODERATE", "HIGH", "SEVERE"]


def test_model_benchmarks():
    with TestClient(app) as client:
        resp = client.get("/api/risk/models/benchmark")
        assert resp.status_code == 200
        data = resp.json()
        assert data["success"] is True
        assert "benchmarks" in data["data"]
