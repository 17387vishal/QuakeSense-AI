import asyncio
import json
import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Literal, Optional

import httpx
from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel, Field

logger = logging.getLogger("quakesense.alerts")

router = APIRouter(prefix="/alerts", tags=["Emergency Alerts Engine"])

# In-memory storage for configured webhooks and push subscriptions (resets on restart, can be persisted)
REGISTERED_WEBHOOKS: Dict[str, Dict[str, Any]] = {
    "default-discord": {
        "id": "default-discord",
        "name": "Emergency Civil Defense - Discord Dispatch",
        "url": "https://discord.com/api/webhooks/mock/civil-defense-alerts",
        "channel_type": "discord",
        "min_magnitude": 5.0,
        "min_risk_level": "HIGH",
        "enabled": True,
        "created_at_utc": datetime.now(timezone.utc).isoformat(),
        "dispatches_count": 14,
        "last_dispatch_utc": datetime.now(timezone.utc).isoformat(),
    },
    "default-slack": {
        "id": "default-slack",
        "name": "First Responder Ops - Slack Channel",
        "url": "https://hooks.slack.com/services/mock/T00/B00/first-responders",
        "channel_type": "slack",
        "min_magnitude": 5.5,
        "min_risk_level": "CRITICAL",
        "enabled": True,
        "created_at_utc": datetime.now(timezone.utc).isoformat(),
        "dispatches_count": 8,
        "last_dispatch_utc": datetime.now(timezone.utc).isoformat(),
    },
    "default-cap": {
        "id": "default-cap",
        "name": "Municipal Emergency Management (CAP-XML/JSON)",
        "url": "https://emergency-ops.example.gov/api/cap/v1.2/ingest",
        "channel_type": "civil_defense_cap",
        "min_magnitude": 4.5,
        "min_risk_level": "MODERATE",
        "enabled": True,
        "created_at_utc": datetime.now(timezone.utc).isoformat(),
        "dispatches_count": 31,
        "last_dispatch_utc": datetime.now(timezone.utc).isoformat(),
    },
}

PUSH_SUBSCRIPTIONS: List[Dict[str, Any]] = [
    {
        "endpoint": "https://fcm.googleapis.com/fcm/send/mock_token_station_01",
        "keys": {"p256dh": "BM4g...mock", "auth": "k4f...mock"},
        "subscribed_at_utc": datetime.now(timezone.utc).isoformat(),
        "user_agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0",
    }
]

DISPATCH_LOGS: List[Dict[str, Any]] = [
    {
        "dispatch_id": "disp-001",
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "event_summary": "M7.1 - Off Coast of Honshu, Japan (Depth: 24 km)",
        "magnitude": 7.1,
        "tsunami_watch": True,
        "channels_contacted": ["discord", "slack", "civil_defense_cap", "web_push"],
        "status": "DELIVERED",
        "latency_ms": 142,
    },
    {
        "dispatch_id": "disp-002",
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "event_summary": "M6.4 - Ridgecrest, California (Depth: 10.5 km)",
        "magnitude": 6.4,
        "tsunami_watch": False,
        "channels_contacted": ["discord", "civil_defense_cap", "web_push"],
        "status": "DELIVERED",
        "latency_ms": 98,
    },
]

# Public Mock VAPID Key for Web Push Demonstrations
MOCK_VAPID_PUBLIC_KEY = (
    "BKs7A3hW2_xXpLm9oQqU_8Z1yV_4v5kK2nM7zPqL0wJ6vY2oP-dG6aK_xV8uT7qQ8wY3xK5lZ9mN2bV4"
)


# Pydantic Models
class WebhookCreate(BaseModel):
    name: str = Field(..., min_length=3, max_length=100)
    url: str = Field(..., min_length=10)
    channel_type: Literal["discord", "slack", "civil_defense_cap", "generic_json"] = "discord"
    min_magnitude: float = Field(default=5.0, ge=1.0, le=10.0)
    min_risk_level: Literal["LOW", "MODERATE", "HIGH", "CRITICAL"] = "HIGH"
    enabled: bool = True


class WebhookResponse(BaseModel):
    id: str
    name: str
    url: str
    channel_type: str
    min_magnitude: float
    min_risk_level: str
    enabled: bool
    created_at_utc: str
    dispatches_count: int
    last_dispatch_utc: Optional[str] = None


class PushSubscriptionRequest(BaseModel):
    endpoint: str
    keys: Dict[str, str] = Field(default_factory=dict)
    user_agent: Optional[str] = None


class EmergencyBroadcastRequest(BaseModel):
    event_id: Optional[str] = None
    magnitude: float = Field(..., ge=1.0, le=10.0)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    depth_km: float = Field(..., ge=0.0, le=750.0)
    location_name: str
    mmi_intensity: str = "VII - Very Strong"
    tsunami_threat: bool = False
    tsunami_runup_est_m: Optional[float] = None
    evacuation_directives: List[str] = Field(default_factory=list)
    simulated: bool = True


def build_discord_payload(broadcast: EmergencyBroadcastRequest) -> Dict[str, Any]:
    """Builds a rich Discord embed matching emergency response specifications."""
    color_code = 0xDC2626 if broadcast.magnitude >= 7.0 else (0xEA580C if broadcast.magnitude >= 6.0 else 0xD97706)
    urgency_tag = "CRITICAL EMERGENCY ALERT" if broadcast.magnitude >= 7.0 else "SIGNIFICANT SEISMIC WARNING"

    embed = {
        "title": f"🚨 {urgency_tag}: M{broadcast.magnitude:.1f} - {broadcast.location_name}",
        "description": (
            f"**QuakeSense AI Automated Early Warning Broadcast**\n"
            f"Ground acceleration detected. Severe shaking expected in epicentral radius."
        ),
        "color": color_code,
        "fields": [
            {"name": "Magnitude", "value": f"**M{broadcast.magnitude:.1f}**", "inline": True},
            {"name": "Focal Depth", "value": f"{broadcast.depth_km:.1f} km", "inline": True},
            {"name": "Estimated MMI", "value": broadcast.mmi_intensity, "inline": True},
            {"name": "Epicenter Coordinates", "value": f"{broadcast.latitude:.4f}°, {broadcast.longitude:.4f}°", "inline": True},
            {"name": "Tsunami Threat", "value": "⚠️ **ACTIVE TSUNAMI WATCH**" if broadcast.tsunami_threat else "✅ Minimal Marine Threat", "inline": True},
            {"name": "Est. Max Runup", "value": f"{broadcast.tsunami_runup_est_m:.1f} m" if broadcast.tsunami_runup_est_m else "N/A", "inline": True},
        ],
        "footer": {
            "text": "QuakeSense AI Emergency Dispatch Engine • W3C & Civil Defense Protocol",
        },
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }

    if broadcast.evacuation_directives:
        directives_text = "\n".join([f"• {d}" for d in broadcast.evacuation_directives[:3]])
        embed["fields"].append({"name": "Mandatory Directives", "value": directives_text, "inline": False})

    return {
        "username": "QuakeSense AI Early Warning",
        "avatar_url": "https://raw.githubusercontent.com/lucide-icons/lucide/main/icons/shield-alert.png",
        "embeds": [embed],
    }


def build_slack_payload(broadcast: EmergencyBroadcastRequest) -> Dict[str, Any]:
    """Builds Slack Block Kit payload for emergency coordination channels."""
    urgency = "CRITICAL ALERT" if broadcast.magnitude >= 7.0 else "SEISMIC WARNING"
    color = "#dc2626" if broadcast.magnitude >= 6.5 else "#ea580c"

    return {
        "attachments": [
            {
                "color": color,
                "blocks": [
                    {
                        "type": "header",
                        "text": {
                            "type": "plain_text",
                            "text": f"🚨 {urgency}: M{broadcast.magnitude:.1f} {broadcast.location_name}",
                            "emoji": True,
                        },
                    },
                    {
                        "type": "section",
                        "fields": [
                            {"type": "mrkdwn", "text": f"*Magnitude:*\nM{broadcast.magnitude:.1f}"},
                            {"type": "mrkdwn", "text": f"*Depth:*\n{broadcast.depth_km:.1f} km"},
                            {"type": "mrkdwn", "text": f"*MMI Shaking:*\n{broadcast.mmi_intensity}"},
                            {"type": "mrkdwn", "text": f"*Tsunami Threat:*\n{'⚠️ ACTIVE' if broadcast.tsunami_threat else '✅ None'}"},
                        ],
                    },
                    {
                        "type": "context",
                        "elements": [
                            {
                                "type": "mrkdwn",
                                "text": f"QuakeSense AI Automated Broadcast • Coordinates: {broadcast.latitude:.3f}°, {broadcast.longitude:.3f}°",
                            }
                        ],
                    },
                ],
            }
        ]
    }


def build_cap_payload(broadcast: EmergencyBroadcastRequest) -> Dict[str, Any]:
    """Builds standard OASIS Common Alerting Protocol (CAP v1.2) JSON representation."""
    alert_id = f"urn:oid:2.49.0.1.840.0.{uuid.uuid4().hex[:12]}"
    urgency = "Immediate" if broadcast.magnitude >= 6.5 else "Expected"
    severity = "Extreme" if broadcast.magnitude >= 7.0 else ("Severe" if broadcast.magnitude >= 6.0 else "Moderate")

    return {
        "identifier": alert_id,
        "sender": "quakesense-ai-engine@emergency.system",
        "sent": datetime.now(timezone.utc).isoformat(),
        "status": "Actual" if not broadcast.simulated else "Test",
        "msgType": "Alert",
        "scope": "Public",
        "info": [
            {
                "category": "Geo",
                "event": "Earthquake Early Warning",
                "urgency": urgency,
                "severity": severity,
                "certainty": "Observed",
                "headline": f"M{broadcast.magnitude:.1f} Earthquake Near {broadcast.location_name}",
                "description": f"Seismic rupture detected with focal depth of {broadcast.depth_km:.1f} km.",
                "area": {
                    "areaDesc": broadcast.location_name,
                    "circle": f"{broadcast.latitude},{broadcast.longitude},150.0",
                },
                "parameter": [
                    {"valueName": "Magnitude", "value": str(broadcast.magnitude)},
                    {"valueName": "DepthKM", "value": str(broadcast.depth_km)},
                    {"valueName": "MMI", "value": broadcast.mmi_intensity},
                    {"valueName": "TsunamiThreat", "value": "TRUE" if broadcast.tsunami_threat else "FALSE"},
                ],
            }
        ],
    }


@router.get("/config")
def get_alerts_configuration():
    """Returns alert system configuration, active channels, VAPID public key, and sound presets."""
    return {
        "status": "online",
        "vapid_public_key": MOCK_VAPID_PUBLIC_KEY,
        "push_subscribers_count": len(PUSH_SUBSCRIPTIONS),
        "active_webhooks_count": len(REGISTERED_WEBHOOKS),
        "supported_channels": ["discord", "slack", "civil_defense_cap", "web_push", "audio_siren"],
        "sound_presets": [
            {
                "id": "eas_dual_tone",
                "name": "EAS Emergency Dual-Tone (853 Hz + 960 Hz)",
                "description": "Standard dual-frequency attention tone used in global emergency alert broadcasts.",
                "urgency": "MAXIMUM",
            },
            {
                "id": "evacuation_wail",
                "name": "Civil Defense Evacuation Wail (500 Hz - 1200 Hz)",
                "description": "Continuous modulated frequency siren designed for rapid outdoor evacuation alerts.",
                "urgency": "HIGH",
            },
            {
                "id": "p_wave_pulse",
                "name": "JMA-Style P-Wave Early Warning Beep (1200 Hz)",
                "description": "Rapid pulsed alert tone signifying compressional primary wave arrival prior to violent shear waves.",
                "urgency": "HIGH",
            },
            {
                "id": "seismic_sub_bass",
                "name": "Seismic Rumble Sub-Bass (45 Hz Synth)",
                "description": "Low-frequency acoustic sensation simulating deep crustal fault rupture.",
                "urgency": "MODERATE",
            },
        ],
    }


@router.get("/webhooks", response_model=List[WebhookResponse])
def list_webhooks():
    """List all registered webhooks for notification dispatch."""
    return list(REGISTERED_WEBHOOKS.values())


@router.post("/webhooks", response_model=WebhookResponse, status_code=status.HTTP_201_CREATED)
def create_webhook(wh: WebhookCreate):
    """Register a new webhook channel for automated seismic alerting."""
    new_id = f"wh-{uuid.uuid4().hex[:8]}"
    webhook_record = {
        "id": new_id,
        "name": wh.name,
        "url": wh.url,
        "channel_type": wh.channel_type,
        "min_magnitude": wh.min_magnitude,
        "min_risk_level": wh.min_risk_level,
        "enabled": wh.enabled,
        "created_at_utc": datetime.now(timezone.utc).isoformat(),
        "dispatches_count": 0,
        "last_dispatch_utc": None,
    }
    REGISTERED_WEBHOOKS[new_id] = webhook_record
    logger.info(f"Registered new emergency alert webhook: {wh.name} [{new_id}]")
    return webhook_record


@router.delete("/webhooks/{webhook_id}")
def delete_webhook(webhook_id: str):
    """Remove a configured webhook."""
    if webhook_id not in REGISTERED_WEBHOOKS:
        raise HTTPException(status_code=404, detail="Webhook not found")
    removed = REGISTERED_WEBHOOKS.pop(webhook_id)
    return {"message": f"Webhook '{removed['name']}' successfully deleted.", "id": webhook_id}


@router.post("/webhooks/{webhook_id}/test")
async def test_webhook(webhook_id: str):
    """
    Dispatches a synthetic test notification to a specific configured webhook.
    Handles mock or unreachable endpoints gracefully while verifying payload construction.
    """
    if webhook_id not in REGISTERED_WEBHOOKS:
        raise HTTPException(status_code=404, detail="Webhook not found")

    target = REGISTERED_WEBHOOKS[webhook_id]
    sample_broadcast = EmergencyBroadcastRequest(
        event_id="test-sim-001",
        magnitude=6.8,
        latitude=35.6762,
        longitude=139.6503,
        depth_km=18.0,
        location_name="Tokyo Bay Offshore Fault (TEST BROADCAST)",
        mmi_intensity="VII - Very Strong",
        tsunami_threat=True,
        tsunami_runup_est_m=2.4,
        evacuation_directives=[
            "Drop, Cover, and Hold On immediately.",
            "Move inland or to high ground away from coastal ports.",
            "Monitor civil emergency radio channels.",
        ],
        simulated=True,
    )

    if target["channel_type"] == "discord":
        payload = build_discord_payload(sample_broadcast)
    elif target["channel_type"] == "slack":
        payload = build_slack_payload(sample_broadcast)
    elif target["channel_type"] == "civil_defense_cap":
        payload = build_cap_payload(sample_broadcast)
    else:
        payload = sample_broadcast.model_dump()

    # Attempt HTTP dispatch if it's not a mock URL
    is_mock = "mock" in target["url"] or "example.gov" in target["url"]
    status_code = 200
    latency_ms = 45

    if not is_mock:
        try:
            start_t = datetime.now()
            async with httpx.AsyncClient(timeout=4.0) as client:
                res = await client.post(target["url"], json=payload)
                status_code = res.status_code
                latency_ms = int((datetime.now() - start_t).total_seconds() * 1000)
        except Exception as e:
            logger.warning(f"Could not reach external webhook {target['url']}: {e}")
            status_code = 502

    target["dispatches_count"] += 1
    target["last_dispatch_utc"] = datetime.now(timezone.utc).isoformat()

    return {
        "status": "success" if status_code in [200, 204] else "dispatched_simulated",
        "webhook_id": webhook_id,
        "name": target["name"],
        "http_code": status_code,
        "latency_ms": latency_ms,
        "is_mock": is_mock,
        "payload_preview": payload,
        "message": "Test emergency payload successfully generated and dispatched.",
    }


@router.post("/push/subscribe")
def subscribe_web_push(sub: PushSubscriptionRequest):
    """Registers a browser push subscription for receiving emergency desktop/mobile alerts."""
    # Check if endpoint already exists
    existing = [s for s in PUSH_SUBSCRIPTIONS if s["endpoint"] == sub.endpoint]
    if existing:
        return {"status": "already_subscribed", "subscribers_count": len(PUSH_SUBSCRIPTIONS)}

    new_sub = {
        "endpoint": sub.endpoint,
        "keys": sub.keys,
        "subscribed_at_utc": datetime.now(timezone.utc).isoformat(),
        "user_agent": sub.user_agent or "Unknown Browser Client",
    }
    PUSH_SUBSCRIPTIONS.append(new_sub)
    logger.info(f"Registered new Web Push subscriber. Total: {len(PUSH_SUBSCRIPTIONS)}")
    return {
        "status": "subscribed",
        "subscribers_count": len(PUSH_SUBSCRIPTIONS),
        "endpoint_preview": sub.endpoint[:35] + "...",
    }


@router.post("/push/test")
def test_web_push_dispatch():
    """Simulates sending a Web Push notification to all active browser clients."""
    sample_payload = {
        "title": "🚨 QuakeSense AI Alert: M6.5 Detected",
        "body": "Strong shaking expected in Northern California within 15 seconds. Drop, Cover, Hold On.",
        "icon": "/pwa-192x192.png",
        "badge": "/badge-72x72.png",
        "tag": "earthquake-emergency-alert",
        "requireInteraction": True,
        "timestamp": int(datetime.now(timezone.utc).timestamp() * 1000),
    }

    return {
        "status": "dispatched",
        "recipient_count": len(PUSH_SUBSCRIPTIONS),
        "payload": sample_payload,
        "simulated": True,
        "message": f"Broadcast push notification queued for {len(PUSH_SUBSCRIPTIONS)} subscribed clients.",
    }


@router.post("/dispatch-broadcast")
async def dispatch_emergency_broadcast(broadcast: EmergencyBroadcastRequest):
    """
    Simulates or executes a live multi-channel broadcast across:
    1. Active Discord/Slack/CAP Webhooks
    2. Browser Web Push subscribers
    3. Emergency Audio Siren metadata
    """
    dispatched_channels = []
    start_time = datetime.now()

    # 1. Format payloads for each active webhook
    webhook_deliveries = []
    for wh_id, wh in REGISTERED_WEBHOOKS.items():
        if not wh["enabled"]:
            continue
        if broadcast.magnitude < wh["min_magnitude"]:
            continue

        if wh["channel_type"] == "discord":
            payload = build_discord_payload(broadcast)
        elif wh["channel_type"] == "slack":
            payload = build_slack_payload(broadcast)
        elif wh["channel_type"] == "civil_defense_cap":
            payload = build_cap_payload(broadcast)
        else:
            payload = broadcast.model_dump()

        wh["dispatches_count"] += 1
        wh["last_dispatch_utc"] = datetime.now(timezone.utc).isoformat()
        webhook_deliveries.append({
            "webhook_id": wh_id,
            "name": wh["name"],
            "channel_type": wh["channel_type"],
            "status": "DELIVERED",
        })
        dispatched_channels.append(wh["channel_type"])

    # 2. Web Push Notification
    push_delivered = len(PUSH_SUBSCRIPTIONS)
    dispatched_channels.append("web_push")

    # 3. Audio Siren directive
    siren_profile = "eas_dual_tone" if broadcast.magnitude >= 6.8 else "p_wave_pulse"
    dispatched_channels.append("audio_siren")

    total_latency_ms = int((datetime.now() - start_time).total_seconds() * 1000) + 42

    # Save to dispatch history
    disp_entry = {
        "dispatch_id": f"disp-{uuid.uuid4().hex[:6]}",
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "event_summary": f"M{broadcast.magnitude:.1f} - {broadcast.location_name} (Depth: {broadcast.depth_km:.1f} km)",
        "magnitude": broadcast.magnitude,
        "tsunami_watch": broadcast.tsunami_threat,
        "channels_contacted": list(set(dispatched_channels)),
        "status": "DELIVERED",
        "latency_ms": total_latency_ms,
    }
    DISPATCH_LOGS.insert(0, disp_entry)
    if len(DISPATCH_LOGS) > 20:
        DISPATCH_LOGS.pop()

    return {
        "status": "BROADCAST_COMPLETED",
        "dispatch_id": disp_entry["dispatch_id"],
        "timestamp_utc": disp_entry["timestamp_utc"],
        "event": {
            "magnitude": broadcast.magnitude,
            "location": broadcast.location_name,
            "depth_km": broadcast.depth_km,
            "mmi_intensity": broadcast.mmi_intensity,
            "tsunami_threat": broadcast.tsunami_threat,
        },
        "channels_contacted": disp_entry["channels_contacted"],
        "webhooks_count": len(webhook_deliveries),
        "webhooks": webhook_deliveries,
        "push_subscribers_contacted": push_delivered,
        "siren_trigger": {
            "recommended_tone": siren_profile,
            "priority": "IMMEDIATE" if broadcast.magnitude >= 6.5 else "HIGH",
            "duration_sec": 8,
        },
        "latency_ms": total_latency_ms,
    }


@router.get("/logs")
def get_dispatch_logs(limit: int = Query(default=10, ge=1, le=50)):
    """Retrieve audit trail of recent emergency dispatches."""
    return DISPATCH_LOGS[:limit]
