import pytest
from fastapi.testclient import TestClient
from backend.app.main import app
from backend.app.core.config import settings
from backend.app.db.init_db import init_database


@pytest.fixture(scope="session", autouse=True)
def setup_db():
    init_database()


def test_root_endpoint():
    with TestClient(app) as client:
        response = client.get("/")
        assert response.status_code == 200
        data = response.json()
        assert data["app"] == settings.APP_NAME
        assert data["status"] == "online"
        assert "disclaimer" in data
        assert response.headers.get("x-quakesense-disclaimer") == settings.RESEARCH_DISCLAIMER


def test_health_endpoint():
    with TestClient(app) as client:
        response = client.get("/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] in ["ok", "degraded"]
        assert data["app_name"] == settings.APP_NAME
        assert data["disclaimer"] == settings.RESEARCH_DISCLAIMER


def test_regions_endpoint():
    with TestClient(app) as client:
        response = client.get("/api/regions")
        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert isinstance(data["data"], list)
        codes = [r["code"] for r in data["data"]]
        assert "california_saf" in codes
        assert "japan_honshu" in codes
