import pytest
from fastapi.testclient import TestClient
from backend.app.main import app

client = TestClient(app)


def test_seismogram_generation():
    """Verify 3-component synthetic seismogram generation with P/S picks and STA/LTA."""
    response = client.get(
        "/api/seismogram/generate?magnitude=6.4&distance_km=60.0&depth_km=15.0&station_code=IU.MAJO"
    )
    assert response.status_code == 200
    data = response.json()
    assert data["station_code"] == "IU.MAJO"
    assert data["p_arrival_sec"] > 0
    assert data["s_arrival_sec"] > data["p_arrival_sec"]
    assert data["sp_lag_sec"] == pytest.approx(data["s_arrival_sec"] - data["p_arrival_sec"], abs=0.01)
    assert data["pga_cms2"] > 0
    assert "mmi_roman" in data
    assert len(data["waveform"]) > 50

    # Ensure STA/LTA ratio is calculated
    first_pt = data["waveform"][0]
    assert "z_amp" in first_pt
    assert "sta_lta_ratio" in first_pt


def test_tsunami_evaluation_shallow_subduction():
    """Verify shallow oceanic subduction tsunami propagation calculation."""
    response = client.get(
        "/api/tsunami/evaluate?latitude=38.3&longitude=142.4&magnitude=8.0&depth_km=20.0"
    )
    assert response.status_code == 200
    data = response.json()
    assert data["is_oceanic_or_coastal"] is True
    assert data["deep_ocean_speed_kmh"] > 600.0  # Approx 712 km/h
    assert data["tsunami_threat_code"] in ["TSUNAMI_WARNING", "TSUNAMI_WATCH"]
    assert data["estimated_runup_max_m"] > 3.0
    assert len(data["threatened_coastal_harbors"]) > 0
    assert len(data["evacuation_directives"]) > 0


def test_tsunami_evaluation_deep_non_threat():
    """Verify deep earthquake does not trigger catastrophic tsunami warning."""
    response = client.get(
        "/api/tsunami/evaluate?latitude=28.0&longitude=139.0&magnitude=5.5&depth_km=450.0"
    )
    assert response.status_code == 200
    data = response.json()
    assert data["tsunami_threat_code"] == "NO_THREAT"


def test_geophysicist_agent_investigate():
    """Verify ReAct Geophysicist Agent multi-step reasoning and critic audit."""
    response = client.post(
        "/api/agent/investigate",
        json={"scenario_key": "cascadia"},
    )
    assert response.status_code == 200
    data = response.json()
    assert "Cascadia" in data["scenario_name"]
    assert len(data["thought_trace"]) >= 4

    # Verify tool calls inside thought steps
    step1 = data["thought_trace"][0]
    assert step1["tool_call"] is not None
    assert step1["tool_call"]["tool_name"] == "tool_query_seismicity"

    # Verify Geophysical Critic
    assert data["critic_audit"]["is_physically_consistent"] is True
    assert data["critic_audit"]["focal_geometry_valid"] is True
    assert len(data["action_items"]) > 0
