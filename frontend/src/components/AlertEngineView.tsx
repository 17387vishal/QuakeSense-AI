import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Bell,
  Volume2,
  VolumeX,
  Play,
  Square,
  Radio,
  Send,
  Plus,
  Trash2,
  Activity,
  CheckCircle,
  RefreshCw,
  Code,
  Zap,
} from "lucide-react";
import { sirenEngine, type SirenPreset } from "../utils/audioSiren";

interface WebhookItem {
  id: string;
  name: string;
  url: string;
  channel_type: "discord" | "slack" | "civil_defense_cap" | "generic_json";
  min_magnitude: number;
  min_risk_level: string;
  enabled: boolean;
  dispatches_count: number;
  last_dispatch_utc?: string;
}

interface DispatchLog {
  dispatch_id: string;
  timestamp_utc: string;
  event_summary: string;
  magnitude: number;
  tsunami_watch: boolean;
  channels_contacted: string[];
  status: string;
  latency_ms: number;
}

interface AlertConfig {
  vapid_public_key: string;
  push_subscribers_count: number;
  active_webhooks_count: number;
  sound_presets: {
    id: SirenPreset;
    name: string;
    description: string;
    urgency: string;
  }[];
}

const PRESET_SCENARIOS = [
  {
    name: "M7.4 Tohoku Subduction (Catastrophic)",
    magnitude: 7.4,
    latitude: 38.32,
    longitude: 142.37,
    depth_km: 24.0,
    location_name: "Off Coast of Miyagi Prefecture, Japan",
    mmi: "VIII - Severe",
    tsunami: true,
    runup_m: 5.2,
    directives: [
      "Evacuate coastal zones to designated vertical tsunami shelters.",
      "Drop, Cover, and Hold On immediately.",
      "Shut off gas and main circuit breakers.",
    ],
  },
  {
    name: "M6.9 San Andreas Fault (Hayward Segment)",
    magnitude: 6.9,
    latitude: 37.77,
    longitude: -122.22,
    depth_km: 9.8,
    location_name: "East Bay, San Francisco Bay Area, CA",
    mmi: "VIII - Severe",
    tsunami: false,
    runup_m: 0.0,
    directives: [
      "Drop, cover, and hold under sturdy desks.",
      "Expect violent shaking; stay clear of glass facades.",
      "Keep transportation corridors open for civil emergency vehicles.",
    ],
  },
  {
    name: "M8.1 Cascadia Megathrust (Subduction Zone)",
    magnitude: 8.1,
    latitude: 45.12,
    longitude: -124.85,
    depth_km: 18.5,
    location_name: "Cascadia Offshore Plate Boundary, Oregon",
    mmi: "IX - Violent",
    tsunami: true,
    runup_m: 11.5,
    directives: [
      "Immediate catastrophic tsunami warning issued for entire Pacific Northwest coastline.",
      "Proceed immediately on foot to terrain above 30 meters elevation.",
      "Do not wait for sirens if strong shaking was felt.",
    ],
  },
  {
    name: "M5.2 Ridgecrest Moderate Swarm",
    magnitude: 5.2,
    latitude: 35.76,
    longitude: -117.58,
    depth_km: 7.2,
    location_name: "Searles Valley, California",
    mmi: "VI - Strong",
    tsunami: false,
    runup_m: 0.0,
    directives: [
      "Moderate shaking reported; inspect residential foundations for hairline shear cracks.",
    ],
  },
];

export const AlertEngineView: React.FC = () => {
  // Config & State
  const [config, setConfig] = useState<AlertConfig | null>(null);
  const [webhooks, setWebhooks] = useState<WebhookItem[]>([]);
  const [logs, setLogs] = useState<DispatchLog[]>([]);
  const [selectedScenarioIdx, setSelectedScenarioIdx] = useState<number>(0);
  const [isBroadcasting, setIsBroadcasting] = useState<boolean>(false);
  const [broadcastResult, setBroadcastResult] = useState<any | null>(null);
  const [notificationStatus, setNotificationStatus] = useState<string>("default");

  // Web Audio state
  const [activeSoundPreset, setActiveSoundPreset] = useState<SirenPreset>("eas_dual_tone");
  const [isPlayingAudio, setIsPlayingAudio] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(0.65);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number | null>(null);

  // New Webhook Modal/Form
  const [showAddWebhook, setShowAddWebhook] = useState<boolean>(false);
  const [newWhName, setNewWhName] = useState<string>("");
  const [newWhUrl, setNewWhUrl] = useState<string>("");
  const [newWhType, setNewWhType] = useState<"discord" | "slack" | "civil_defense_cap">("discord");
  const [newWhMinMag, setNewWhMinMag] = useState<number>(5.0);

  // Webhook Test result preview
  const [testingWhId, setTestingWhId] = useState<string | null>(null);
  const [testPayloadPreview, setTestPayloadPreview] = useState<any | null>(null);

  // Check Notification API permission
  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setNotificationStatus(Notification.permission);
    }
  }, []);

  // Fetch initial alert system status
  const loadAlertData = useCallback(async () => {
    try {
      const [cfgRes, whRes, logRes] = await Promise.all([
        fetch("/api/alerts/config"),
        fetch("/api/alerts/webhooks"),
        fetch("/api/alerts/logs"),
      ]);

      if (cfgRes.ok) setConfig(await cfgRes.json());
      if (whRes.ok) setWebhooks(await whRes.json());
      if (logRes.ok) setLogs(await logRes.json());
    } catch (e) {
      console.warn("Could not load alerts backend data", e);
    }
  }, []);

  useEffect(() => {
    loadAlertData();
  }, [loadAlertData]);

  // Web Audio Oscilloscope / Visualizer Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const renderVisualizer = () => {
      animFrameRef.current = requestAnimationFrame(renderVisualizer);
      const analyser = sirenEngine.getAnalyser();

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#090d16";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (!analyser || !sirenEngine.isPlaying()) {
        // Idle resting line with subtle glow
        ctx.strokeStyle = "#1e293b";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, canvas.height / 2);
        ctx.lineTo(canvas.width, canvas.height / 2);
        ctx.stroke();

        ctx.fillStyle = "#64748b";
        ctx.font = "11px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Web Audio Synthesizer Inactive - Press Play to Test Tone", canvas.width / 2, canvas.height / 2 - 10);
        return;
      }

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);
      analyser.getByteTimeDomainData(dataArray);

      // Draw real-time oscillating wave
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = activeSoundPreset === "eas_dual_tone" ? "#ef4444" : activeSoundPreset === "evacuation_wail" ? "#f97316" : "#38bdf8";
      ctx.shadowBlur = 10;
      ctx.shadowColor = ctx.strokeStyle;

      ctx.beginPath();
      const sliceWidth = canvas.width / bufferLength;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        const v = dataArray[i] / 128.0;
        const y = (v * canvas.height) / 2;

        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
        x += sliceWidth;
      }

      ctx.lineTo(canvas.width, canvas.height / 2);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Draw acoustic frequency indicator
      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 11px monospace";
      ctx.textAlign = "right";
      ctx.fillText(`SYNTH ACTIVE: ${activeSoundPreset.toUpperCase()}`, canvas.width - 14, 22);
    };

    renderVisualizer();

    return () => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, [activeSoundPreset]);

  // Audio Control Handlers
  const handlePlaySound = (preset: SirenPreset) => {
    setActiveSoundPreset(preset);
    sirenEngine.play(preset, isMuted ? 0.0 : volume, 10);
    setIsPlayingAudio(true);
  };

  const handleStopSound = () => {
    sirenEngine.stop();
    setIsPlayingAudio(false);
  };

  const handleVolumeChange = (newVol: number) => {
    setVolume(newVol);
    if (!isMuted) {
      sirenEngine.setVolume(newVol);
    }
  };

  const toggleMute = () => {
    const nextMute = !isMuted;
    setIsMuted(nextMute);
    sirenEngine.setVolume(nextMute ? 0.0 : volume);
  };

  // Browser Web Push Request
  const handleRequestPushPermission = async () => {
    if (!("Notification" in window)) {
      alert("This browser does not support desktop notifications.");
      return;
    }
    const permission = await Notification.requestPermission();
    setNotificationStatus(permission);

    if (permission === "granted") {
      try {
        await fetch("/api/alerts/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            endpoint: `https://fcm.googleapis.com/fcm/client_${Math.random().toString(36).substring(2, 9)}`,
            keys: { p256dh: "browser_auth_token_mock", auth: "auth_key_mock" },
            user_agent: navigator.userAgent,
          }),
        });
        await loadAlertData();
      } catch (err) {
        console.error("Subscription register failed", err);
      }
    }
  };

  const handleTestWebPush = async () => {
    if (Notification.permission === "granted") {
      new Notification("🚨 QuakeSense AI Emergency Alert", {
        body: "TEST BROADCAST: M7.2 Oceanic Subduction detected. Early warning siren triggered.",
        icon: "https://raw.githubusercontent.com/lucide-icons/lucide/main/icons/shield-alert.png",
      });
    }

    try {
      const res = await fetch("/api/alerts/push/test", { method: "POST" });
      if (res.ok) {
        const json = await res.json();
        alert(`Web Push Triggered: ${json.message}`);
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Webhook Management
  const handleAddWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWhName || !newWhUrl) return;

    try {
      const res = await fetch("/api/alerts/webhooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newWhName,
          url: newWhUrl,
          channel_type: newWhType,
          min_magnitude: newWhMinMag,
          min_risk_level: "HIGH",
          enabled: true,
        }),
      });

      if (res.ok) {
        setShowAddWebhook(false);
        setNewWhName("");
        setNewWhUrl("");
        await loadAlertData();
      }
    } catch (e) {
      console.error("Failed adding webhook", e);
    }
  };

  const handleDeleteWebhook = async (id: string) => {
    if (!confirm("Remove this emergency dispatch webhook?")) return;
    try {
      await fetch(`/api/alerts/webhooks/${id}`, { method: "DELETE" });
      await loadAlertData();
    } catch (e) {
      console.error(e);
    }
  };

  const handleTestWebhook = async (id: string) => {
    setTestingWhId(id);
    try {
      const res = await fetch(`/api/alerts/webhooks/${id}/test`, { method: "POST" });
      if (res.ok) {
        const json = await res.json();
        setTestPayloadPreview(json);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setTestingWhId(null);
    }
  };

  // Full Multi-Channel Broadcast Simulation
  const handleTriggerBroadcast = async () => {
    setIsBroadcasting(true);
    const scenario = PRESET_SCENARIOS[selectedScenarioIdx];

    // Trigger local audio siren immediately
    const toneToPlay: SirenPreset = scenario.magnitude >= 7.0 ? "eas_dual_tone" : "p_wave_pulse";
    handlePlaySound(toneToPlay);

    // Trigger desktop notification if allowed
    if (Notification.permission === "granted") {
      new Notification(`🚨 CRITICAL SEISMIC WARNING: M${scenario.magnitude}`, {
        body: `${scenario.location_name}. Severe shaking imminent. ${scenario.directives[0]}`,
        icon: "https://raw.githubusercontent.com/lucide-icons/lucide/main/icons/shield-alert.png",
      });
    }

    try {
      const res = await fetch("/api/alerts/dispatch-broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          magnitude: scenario.magnitude,
          latitude: scenario.latitude,
          longitude: scenario.longitude,
          depth_km: scenario.depth_km,
          location_name: scenario.location_name,
          mmi_intensity: scenario.mmi,
          tsunami_threat: scenario.tsunami,
          tsunami_runup_est_m: scenario.runup_m,
          evacuation_directives: scenario.directives,
          simulated: true,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setBroadcastResult(data);
        await loadAlertData();
      }
    } catch (e) {
      console.error("Emergency broadcast failed", e);
    } finally {
      setIsBroadcasting(false);
    }
  };

  const selectedScenario = PRESET_SCENARIOS[selectedScenarioIdx];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }} className="fade-in">
      {/* Title & Engine Status Header */}
      <div
        className="glass-panel"
        style={{
          padding: "24px",
          background: "linear-gradient(135deg, rgba(254, 242, 242, 0.9) 0%, rgba(255, 255, 255, 0.95) 100%)",
          border: "1px solid #fecaca",
          boxShadow: "0 10px 25px -5px rgba(220, 38, 38, 0.08)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <span
                style={{
                  background: "#dc2626",
                  color: "#ffffff",
                  padding: "6px",
                  borderRadius: "10px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxShadow: "0 4px 12px rgba(220, 38, 38, 0.35)",
                }}
              >
                <Bell size={20} />
              </span>
              <div>
                <h1 style={{ fontSize: "20px", fontWeight: 800, color: "#991b1b", margin: 0 }}>
                  Automated Multi-Channel Alert Engine & Siren Deck
                </h1>
                <p style={{ fontSize: "13px", color: "var(--text-secondary)", margin: "4px 0 0 0" }}>
                  Low-latency emergency dispatch across Webhooks (Discord / Slack / CAP-v1.2), W3C Web Push, and synthetic Web Audio sirens.
                </p>
              </div>
            </div>
          </div>

          {/* Quick Metrics Badges */}
          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
            <div style={{ background: "#ffffff", padding: "8px 14px", borderRadius: "8px", border: "1px solid #fee2e2" }}>
              <div style={{ fontSize: "10px", textTransform: "uppercase", color: "var(--text-muted)", fontWeight: 700 }}>
                Active Webhooks
              </div>
              <div style={{ fontSize: "16px", fontWeight: 800, color: "#b91c1c" }}>
                {webhooks.length} Endpoints
              </div>
            </div>

            <div style={{ background: "#ffffff", padding: "8px 14px", borderRadius: "8px", border: "1px solid #fee2e2" }}>
              <div style={{ fontSize: "10px", textTransform: "uppercase", color: "var(--text-muted)", fontWeight: 700 }}>
                Web Push Clients
              </div>
              <div style={{ fontSize: "16px", fontWeight: 800, color: "#b91c1c" }}>
                {config?.push_subscribers_count ?? 1} Subscribed
              </div>
            </div>

            <div style={{ background: "#ffffff", padding: "8px 14px", borderRadius: "8px", border: "1px solid #fee2e2" }}>
              <div style={{ fontSize: "10px", textTransform: "uppercase", color: "var(--text-muted)", fontWeight: 700 }}>
                Acoustic Siren
              </div>
              <div style={{ fontSize: "16px", fontWeight: 800, color: isPlayingAudio ? "#dc2626" : "#059669", display: "flex", alignItems: "center", gap: "6px" }}>
                <span className={isPlayingAudio ? "live-pulse-dot" : ""} style={{ width: "8px", height: "8px", background: isPlayingAudio ? "#dc2626" : "#059669", borderRadius: "50%" }} />
                {isPlayingAudio ? "TRANSMITTING" : "STANDBY"}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid: Broadcast Simulator + Siren Deck */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(480px, 1fr))", gap: "20px" }}>
        {/* Left Column: Live Emergency Dispatch Simulator */}
        <div className="glass-panel" style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "8px" }}>
              <Radio size={18} color="#dc2626" />
              Live Emergency Broadcast Simulator
            </h2>
            <span style={{ fontSize: "11px", fontWeight: 700, background: "#fee2e2", color: "#b91c1c", padding: "3px 8px", borderRadius: "6px" }}>
              EAS & W3C PROTOCOL
            </span>
          </div>

          <p style={{ fontSize: "12.5px", color: "var(--text-secondary)", margin: 0 }}>
            Select a high-threat seismic rupture scenario to trigger an immediate simultaneous broadcast across all registered channels:
          </p>

          {/* Scenario Selector */}
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {PRESET_SCENARIOS.map((sc, idx) => (
              <div
                key={sc.name}
                onClick={() => setSelectedScenarioIdx(idx)}
                style={{
                  padding: "12px 14px",
                  borderRadius: "8px",
                  border: selectedScenarioIdx === idx ? "2px solid #dc2626" : "1px solid var(--border-subtle)",
                  background: selectedScenarioIdx === idx ? "#fff5f5" : "#fafafa",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: selectedScenarioIdx === idx ? "#991b1b" : "var(--text-primary)" }}>
                    {sc.name}
                  </div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                    Depth: {sc.depth_km} km &bull; MMI: {sc.mmi} &bull; {sc.tsunami ? "⚠️ Active Tsunami Threat" : "✅ No Ocean Tsunami"}
                  </div>
                </div>
                <span
                  style={{
                    background: sc.magnitude >= 7.5 ? "#b91c1c" : sc.magnitude >= 6.5 ? "#ea580c" : "#0284c7",
                    color: "#ffffff",
                    fontWeight: 800,
                    fontSize: "12px",
                    padding: "3px 8px",
                    borderRadius: "6px",
                    fontFamily: "var(--font-mono)",
                  }}
                >
                  M{sc.magnitude.toFixed(1)}
                </span>
              </div>
            ))}
          </div>

          {/* Action Directives Card */}
          <div style={{ background: "#f8fafc", padding: "12px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
            <div style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", color: "var(--text-muted)", marginBottom: "6px" }}>
              Active Civil Directives for Scenario
            </div>
            <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "12px", color: "var(--text-secondary)", display: "flex", flexDirection: "column", gap: "4px" }}>
              {selectedScenario.directives.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          </div>

          {/* Broadcast Trigger Button */}
          <button
            onClick={handleTriggerBroadcast}
            disabled={isBroadcasting}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "10px",
              background: isBroadcasting ? "#9ca3af" : "linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)",
              color: "#ffffff",
              border: "none",
              borderRadius: "10px",
              padding: "14px 20px",
              fontSize: "14px",
              fontWeight: 800,
              cursor: isBroadcasting ? "not-allowed" : "pointer",
              boxShadow: "0 6px 18px rgba(220, 38, 38, 0.4)",
              transition: "transform 0.1s ease",
            }}
          >
            <Zap size={18} />
            {isBroadcasting ? "DISPATCHING ACROSS ALL CHANNELS..." : "🚨 SIMULATE EMERGENCY BROADCAST NOW"}
          </button>

          {/* Broadcast Response Panel */}
          {broadcastResult && (
            <div
              style={{
                marginTop: "10px",
                padding: "14px",
                borderRadius: "8px",
                background: "#ecfdf5",
                border: "1px solid #a7f3d0",
                color: "#065f46",
                fontSize: "12px",
              }}
            >
              <div style={{ fontWeight: 800, display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
                <CheckCircle size={15} /> BROADCAST SUCCESSFULLY DISPATCHED ({broadcastResult.latency_ms} ms)
              </div>
              <div>Dispatch ID: <code>{broadcastResult.dispatch_id}</code></div>
              <div style={{ marginTop: "4px" }}>
                Channels Reached: <b>{broadcastResult.channels_contacted.join(", ")}</b> ({broadcastResult.webhooks_count} Webhooks, {broadcastResult.push_subscribers_contacted} Browser Push Clients)
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Web Audio Siren Synthesizer Deck */}
        <div className="glass-panel" style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "8px" }}>
              <Volume2 size={18} color="#0284c7" />
              Acoustic Siren Synthesizer & Oscilloscope
            </h2>
            <span style={{ fontSize: "11px", fontWeight: 700, background: "#e0f2fe", color: "#0369a1", padding: "3px 8px", borderRadius: "6px" }}>
              WEB AUDIO API
            </span>
          </div>

          <p style={{ fontSize: "12.5px", color: "var(--text-secondary)", margin: 0 }}>
            Zero-latency dual-frequency oscillators generating authentic Emergency Alert System (EAS) tones and evacuation sirens directly in the browser:
          </p>

          {/* Real-Time Audio Canvas Oscilloscope */}
          <div style={{ borderRadius: "10px", overflow: "hidden", border: "1px solid #334155", position: "relative" }}>
            <canvas
              ref={canvasRef}
              width={520}
              height={140}
              style={{ width: "100%", height: "140px", display: "block" }}
            />
          </div>

          {/* Tone Selector Deck */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
            {config?.sound_presets.map((preset) => {
              const isActive = activeSoundPreset === preset.id && isPlayingAudio;
              return (
                <div
                  key={preset.id}
                  onClick={() => handlePlaySound(preset.id)}
                  style={{
                    padding: "10px 12px",
                    borderRadius: "8px",
                    border: isActive ? "2px solid #ef4444" : "1px solid var(--border-subtle)",
                    background: isActive ? "#fee2e2" : "#ffffff",
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: isActive ? "#991b1b" : "var(--text-primary)" }}>
                      {preset.name}
                    </div>
                    {isActive ? <Square size={13} color="#dc2626" fill="#dc2626" /> : <Play size={13} color="#0284c7" fill="#0284c7" />}
                  </div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "4px" }}>
                    {preset.description}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Audio Controls Bar */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              background: "#f8fafc",
              padding: "12px 16px",
              borderRadius: "8px",
              border: "1px solid #e2e8f0",
              flexWrap: "wrap",
              gap: "12px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              {isPlayingAudio ? (
                <button
                  onClick={handleStopSound}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    background: "#dc2626",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "6px",
                    padding: "6px 14px",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  <Square size={13} fill="#ffffff" /> Stop Siren
                </button>
              ) : (
                <button
                  onClick={() => handlePlaySound(activeSoundPreset)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    background: "#0284c7",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "6px",
                    padding: "6px 14px",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  <Play size={13} fill="#ffffff" /> Play Siren
                </button>
              )}

              <button
                onClick={toggleMute}
                style={{
                  background: "transparent",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: "6px",
                  padding: "6px 10px",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  color: isMuted ? "#dc2626" : "var(--text-secondary)",
                }}
                title={isMuted ? "Unmute" : "Mute"}
              >
                {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
              </button>
            </div>

            {/* Volume Slider */}
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 600 }}>Volume:</span>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={isMuted ? 0 : volume}
                onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                style={{ width: "90px", cursor: "pointer" }}
              />
              <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-primary)", width: "32px" }}>
                {isMuted ? "0%" : `${Math.round(volume * 100)}%`}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Web Push Notifications & Webhook Registry */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(480px, 1fr))", gap: "20px" }}>
        {/* Browser Web Push Notifications */}
        <div className="glass-panel" style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "8px" }}>
              <Bell size={17} color="#059669" />
              W3C Browser Push & Notification Service
            </h3>
            <span
              style={{
                fontSize: "11px",
                fontWeight: 700,
                padding: "3px 8px",
                borderRadius: "6px",
                background: notificationStatus === "granted" ? "#ecfdf5" : "#fffbeb",
                color: notificationStatus === "granted" ? "#065f46" : "#b45309",
              }}
            >
              PERMISSION: {notificationStatus.toUpperCase()}
            </span>
          </div>

          <p style={{ fontSize: "12px", color: "var(--text-secondary)", margin: 0 }}>
            Allows QuakeSense AI to deliver critical emergency alarms directly to the user's desktop or mobile device even when the browser tab is idle.
          </p>

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            {notificationStatus !== "granted" ? (
              <button
                onClick={handleRequestPushPermission}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  background: "#059669",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "7px",
                  padding: "8px 16px",
                  fontSize: "12px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                <CheckCircle size={14} /> Enable Desktop Push Notifications
              </button>
            ) : (
              <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "#047857", fontWeight: 600 }}>
                <CheckCircle size={15} /> Push Notifications Active & Authorized
              </div>
            )}

            <button
              onClick={handleTestWebPush}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                background: "#ffffff",
                border: "1px solid var(--border-subtle)",
                borderRadius: "7px",
                padding: "8px 16px",
                fontSize: "12px",
                fontWeight: 700,
                cursor: "pointer",
                color: "var(--text-primary)",
              }}
            >
              <Send size={14} /> Send Test Push Notice
            </button>
          </div>

          {/* VAPID Public Key Preview */}
          <div style={{ background: "#f8fafc", padding: "10px 12px", borderRadius: "6px", border: "1px solid #e2e8f0", fontSize: "11px" }}>
            <span style={{ color: "var(--text-muted)", fontWeight: 700 }}>VAPID PUBLIC KEY (RFC 8292): </span>
            <code style={{ color: "#0284c7" }}>{config?.vapid_public_key.substring(0, 36)}...</code>
          </div>
        </div>

        {/* Webhook Management & Civil Defense Feeds */}
        <div className="glass-panel" style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "8px" }}>
              <Radio size={17} color="#7c3aed" />
              Emergency Webhooks & Civil Defense Registry
            </h3>
            <button
              onClick={() => setShowAddWebhook(!showAddWebhook)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "4px",
                background: "#7c3aed",
                color: "#ffffff",
                border: "none",
                borderRadius: "6px",
                padding: "5px 10px",
                fontSize: "11px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              <Plus size={13} /> Add Webhook
            </button>
          </div>

          {/* Collapsible Add Webhook Form */}
          {showAddWebhook && (
            <form
              onSubmit={handleAddWebhook}
              style={{
                background: "#faf5ff",
                padding: "14px",
                borderRadius: "8px",
                border: "1px solid #e9d5ff",
                display: "flex",
                flexDirection: "column",
                gap: "10px",
              }}
            >
              <div style={{ fontSize: "12px", fontWeight: 700, color: "#6b21a8" }}>
                Register New Emergency Dispatch Webhook
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <input
                  type="text"
                  placeholder="Channel Name (e.g. Discord Ops)"
                  value={newWhName}
                  onChange={(e) => setNewWhName(e.target.value)}
                  style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #d8b4fe", fontSize: "12px" }}
                  required
                />
                <select
                  value={newWhType}
                  onChange={(e) => setNewWhType(e.target.value as any)}
                  style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #d8b4fe", fontSize: "12px" }}
                >
                  <option value="discord">Discord Embed Webhook</option>
                  <option value="slack">Slack Block Kit Webhook</option>
                  <option value="civil_defense_cap">OASIS CAP v1.2 XML/JSON</option>
                </select>
              </div>
              <input
                type="url"
                placeholder="Webhook URL (https://...)"
                value={newWhUrl}
                onChange={(e) => setNewWhUrl(e.target.value)}
                style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #d8b4fe", fontSize: "12px" }}
                required
              />
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", color: "var(--text-secondary)" }}>
                  <span>Min Magnitude Trigger:</span>
                  <input
                    type="number"
                    step="0.1"
                    min="1.0"
                    max="9.0"
                    value={newWhMinMag}
                    onChange={(e) => setNewWhMinMag(parseFloat(e.target.value))}
                    style={{ width: "60px", padding: "4px 8px", borderRadius: "4px", border: "1px solid #d8b4fe" }}
                  />
                </div>
                <button
                  type="submit"
                  style={{
                    background: "#7c3aed",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "6px",
                    padding: "6px 14px",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Save Webhook
                </button>
              </div>
            </form>
          )}

          {/* Webhook List */}
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {webhooks.map((wh) => (
              <div
                key={wh.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "10px 14px",
                  borderRadius: "8px",
                  background: "#ffffff",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>
                      {wh.name}
                    </span>
                    <span
                      style={{
                        fontSize: "10px",
                        fontWeight: 700,
                        textTransform: "uppercase",
                        padding: "1px 6px",
                        borderRadius: "4px",
                        background: wh.channel_type === "discord" ? "#e0e7ff" : wh.channel_type === "slack" ? "#fef3c7" : "#ecfdf5",
                        color: wh.channel_type === "discord" ? "#3730a3" : wh.channel_type === "slack" ? "#92400e" : "#065f46",
                      }}
                    >
                      {wh.channel_type}
                    </span>
                  </div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                    Trigger: M &ge; {wh.min_magnitude.toFixed(1)} &bull; Dispatches: {wh.dispatches_count} &bull; URL: {wh.url.substring(0, 38)}...
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <button
                    onClick={() => handleTestWebhook(wh.id)}
                    disabled={testingWhId === wh.id}
                    style={{
                      background: "#f1f5f9",
                      border: "1px solid #cbd5e1",
                      borderRadius: "6px",
                      padding: "4px 8px",
                      fontSize: "11px",
                      fontWeight: 600,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                    }}
                    title="Send test payload"
                  >
                    <Send size={11} /> {testingWhId === wh.id ? "Sending..." : "Test"}
                  </button>
                  <button
                    onClick={() => handleDeleteWebhook(wh.id)}
                    style={{
                      background: "transparent",
                      border: "none",
                      color: "#94a3b8",
                      cursor: "pointer",
                      padding: "4px",
                    }}
                    title="Delete webhook"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Test Payload Preview Modal/Card */}
          {testPayloadPreview && (
            <div style={{ background: "#0f172a", color: "#f8fafc", padding: "12px", borderRadius: "8px", fontSize: "11px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                <span style={{ fontWeight: 700, color: "#38bdf8", display: "flex", alignItems: "center", gap: "6px" }}>
                  <Code size={13} /> {testPayloadPreview.name} - Dispatched Payload Preview (HTTP {testPayloadPreview.http_code})
                </span>
                <button
                  onClick={() => setTestPayloadPreview(null)}
                  style={{ background: "transparent", border: "none", color: "#94a3b8", cursor: "pointer" }}
                >
                  ✕
                </button>
              </div>
              <pre style={{ margin: 0, maxHeight: "160px", overflowY: "auto", fontFamily: "monospace", fontSize: "10.5px" }}>
                {JSON.stringify(testPayloadPreview.payload_preview, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </div>

      {/* Row 3: Audit Trail of Recent Dispatches */}
      <div className="glass-panel" style={{ padding: "20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
          <h3 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "8px" }}>
            <Activity size={17} color="#0284c7" />
            Audit Trail of Recent Multi-Channel Dispatches
          </h3>
          <button
            onClick={loadAlertData}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "4px",
              background: "#ffffff",
              border: "1px solid var(--border-subtle)",
              borderRadius: "6px",
              padding: "4px 8px",
              fontSize: "11px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            <RefreshCw size={12} /> Refresh
          </button>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px", textAlign: "left" }}>
            <thead>
              <tr style={{ borderBottom: "2px solid var(--border-subtle)", color: "var(--text-muted)", fontSize: "11px", textTransform: "uppercase" }}>
                <th style={{ padding: "8px 12px" }}>Dispatch ID</th>
                <th style={{ padding: "8px 12px" }}>Timestamp (UTC)</th>
                <th style={{ padding: "8px 12px" }}>Event Summary</th>
                <th style={{ padding: "8px 12px" }}>Magnitude</th>
                <th style={{ padding: "8px 12px" }}>Channels</th>
                <th style={{ padding: "8px 12px" }}>Latency</th>
                <th style={{ padding: "8px 12px" }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.dispatch_id} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                  <td style={{ padding: "8px 12px", fontFamily: "var(--font-mono)", fontWeight: 600 }}>{log.dispatch_id}</td>
                  <td style={{ padding: "8px 12px", color: "var(--text-secondary)" }}>{new Date(log.timestamp_utc).toUTCString().slice(0, 22)}</td>
                  <td style={{ padding: "8px 12px", fontWeight: 600, color: "var(--text-primary)" }}>{log.event_summary}</td>
                  <td style={{ padding: "8px 12px" }}>
                    <span
                      style={{
                        padding: "2px 6px",
                        borderRadius: "4px",
                        fontWeight: 800,
                        fontSize: "11px",
                        background: log.magnitude >= 7.0 ? "#fee2e2" : "#fef3c7",
                        color: log.magnitude >= 7.0 ? "#b91c1c" : "#92400e",
                      }}
                    >
                      M{log.magnitude.toFixed(1)}
                    </span>
                  </td>
                  <td style={{ padding: "8px 12px", color: "var(--text-secondary)" }}>
                    {log.channels_contacted.join(", ")}
                  </td>
                  <td style={{ padding: "8px 12px", fontFamily: "var(--font-mono)" }}>{log.latency_ms} ms</td>
                  <td style={{ padding: "8px 12px" }}>
                    <span style={{ color: "#059669", fontWeight: 700, display: "flex", alignItems: "center", gap: "4px" }}>
                      <CheckCircle size={13} /> {log.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
