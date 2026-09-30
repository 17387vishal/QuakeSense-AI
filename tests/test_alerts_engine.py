import pytest
from fastapi.testclient import TestClient
from backend.app.main import app

client = TestClient(app)


def test_alerts_configuration():
    """Verify alert engine config, VAPID key presence, and sound presets."""
    response = client.get("/api/alerts/config")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "online"
    assert "vapid_public_key" in data
    assert len(data["vapid_public_key"]) > 20
    assert len(data["sound_presets"]) >= 4

    preset_ids = [p["id"] for p in data["sound_presets"]]
    assert "eas_dual_tone" in preset_ids
    assert "evacuation_wail" in preset_ids
    assert "p_wave_pulse" in preset_ids


def test_webhooks_crud_and_test():
    """Verify listing webhooks, creating a new webhook, testing, and deleting."""
    # 1. List
    list_res = client.get("/api/alerts/webhooks")
    assert list_res.status_code == 200
    webhooks = list_res.json()
    assert len(webhooks) >= 2

    # 2. Create
    new_wh_payload = {
        "name": "State Emergency Management Agency (SEMA)",
        "url": "https://discord.com/api/webhooks/mock/sema-ops",
        "channel_type": "discord",
        "min_magnitude": 6.0,
        "min_risk_level": "HIGH",
        "enabled": True,
    }
    create_res = client.post("/api/alerts/webhooks", json=new_wh_payload)
    assert create_res.status_code == 201
    wh_created = create_res.json()
    wh_id = wh_created["id"]
    assert wh_created["name"] == new_wh_payload["name"]

    # 3. Test Webhook dispatch
    test_res = client.post(f"/api/alerts/webhooks/{wh_id}/test")
    assert test_res.status_code == 200
    test_data = test_res.json()
    assert test_data["status"] in ["success", "dispatched_simulated"]
    assert "payload_preview" in test_data
    # Discord payload verification
    assert "embeds" in test_data["payload_preview"]
    assert len(test_data["payload_preview"]["embeds"]) > 0

    # 4. Delete
    del_res = client.delete(f"/api/alerts/webhooks/{wh_id}")
    assert del_res.status_code == 200


def test_web_push_subscription_and_test():
    """Verify browser Web Push subscription registration and mock push broadcast."""
    sub_payload = {
        "endpoint": "https://fcm.googleapis.com/fcm/send/test_client_token_99",
        "keys": {"p256dh": "test_p256dh_key", "auth": "test_auth_key"},
        "user_agent": "PyTest Browser Simulation Agent",
    }
    sub_res = client.post("/api/alerts/push/subscribe", json=sub_payload)
    assert sub_res.status_code == 200
    assert sub_res.json()["status"] in ["subscribed", "already_subscribed"]

    # Push Test
    test_push_res = client.post("/api/alerts/push/test")
    assert test_push_res.status_code == 200
    push_data = test_push_res.json()
    assert push_data["status"] == "dispatched"
    assert "payload" in push_data
    assert "title" in push_data["payload"]


def test_emergency_broadcast_dispatch():
    """Verify live multi-channel broadcast across webhooks, web push, and audio siren metadata."""
    broadcast_request = {
        "magnitude": 7.4,
        "latitude": 38.322,
        "longitude": 142.369,
        "depth_km": 24.0,
        "location_name": "Off Coast of Miyagi Prefecture, Japan",
        "mmi_intensity": "VIII - Severe",
        "tsunami_threat": True,
        "tsunami_runup_est_m": 4.8,
        "evacuation_directives": [
            "Evacuate coastal zones immediately to vertical shelters.",
            "Expect strong aftershocks within 1 hour.",
        ],
        "simulated": True,
    }
    response = client.post("/api/alerts/dispatch-broadcast", json=broadcast_request)
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "BROADCAST_COMPLETED"
    assert "dispatch_id" in data
    assert "discord" in data["channels_contacted"] or "slack" in data["channels_contacted"]
    assert "web_push" in data["channels_contacted"]
    assert "audio_siren" in data["channels_contacted"]
    assert data["siren_trigger"]["recommended_tone"] == "eas_dual_tone"

    # Check logs endpoint
    logs_res = client.get("/api/alerts/logs?limit=5")
    assert logs_res.status_code == 200
    logs = logs_res.json()
    assert len(logs) > 0
    assert logs[0]["magnitude"] == 7.4
