import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Volume2,
  VolumeX,
  RefreshCw,
  Sliders,
} from "lucide-react";

interface WaveformPoint {
  time_sec: number;
  z_amp: number;
  n_amp: number;
  e_amp: number;
  sta_lta_ratio: number;
}

interface SeismogramData {
  station_code: string;
  station_name: string;
  sampling_rate_hz: number;
  duration_sec: number;
  distance_km: number;
  p_arrival_sec: number;
  s_arrival_sec: number;
  sp_lag_sec: number;
  pga_cms2: number;
  pga_percent_g: number;
  mmi_intensity: string;
  mmi_roman: string;
  dominant_frequency_hz: number;
  waveform: WaveformPoint[];
  disclaimer: string;
}

export const SeismogramViewer: React.FC<{
  initialMagnitude?: number;
  initialDistanceKm?: number;
}> = ({ initialMagnitude = 5.8, initialDistanceKm = 48.0 }) => {
  const [magnitude, setMagnitude] = useState<number>(initialMagnitude);
  const [distanceKm, setDistanceKm] = useState<number>(initialDistanceKm);
  const [depthKm, setDepthKm] = useState<number>(18.0);
  const [stationCode, setStationCode] = useState<string>("IU.MAJO");
  const [data, setData] = useState<SeismogramData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [activeChannel, setActiveChannel] = useState<"ALL" | "Z" | "N" | "E">("ALL");
  const [isPlayingAudio, setIsPlayingAudio] = useState<boolean>(false);

  const canvasRefZ = useRef<HTMLCanvasElement | null>(null);
  const canvasRefN = useRef<HTMLCanvasElement | null>(null);
  const canvasRefE = useRef<HTMLCanvasElement | null>(null);
  const canvasRefStaLta = useRef<HTMLCanvasElement | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);

  const fetchSeismogram = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(
        `/api/seismogram/generate?magnitude=${magnitude}&distance_km=${distanceKm}&depth_km=${depthKm}&station_code=${stationCode}`
      );
      if (res.ok) {
        const json: SeismogramData = await res.json();
        setData(json);
      }
    } catch (e) {
      console.error("Seismogram API fetch error:", e);
    } finally {
      setIsLoading(false);
    }
  }, [magnitude, distanceKm, depthKm, stationCode]);

  useEffect(() => {
    fetchSeismogram();
  }, [fetchSeismogram]);

  // Canvas waveform rendering
  const drawWaveform = (
    canvas: HTMLCanvasElement | null,
    points: { x: number; y: number }[],
    strokeColor: string,
    pArr?: number,
    sArr?: number,
    duration?: number
  ) => {
    if (!canvas || points.length === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    // Background subtle grid lines
    ctx.strokeStyle = "#f1f5f9";
    ctx.lineWidth = 1;
    for (let x = 0; x < width; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    // Zero baseline
    ctx.strokeStyle = "#cbd5e1";
    ctx.beginPath();
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    ctx.stroke();

    // Find max amplitude for normalization
    let maxAmp = 0.001;
    for (const pt of points) {
      if (Math.abs(pt.y) > maxAmp) maxAmp = Math.abs(pt.y);
    }

    // Draw trace
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1.8;
    ctx.beginPath();

    const scaleY = (height / 2 - 8) / maxAmp;
    for (let i = 0; i < points.length; i++) {
      const px = (i / (points.length - 1)) * width;
      const py = height / 2 - points[i].y * scaleY;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // P-wave arrival marker
    if (pArr !== undefined && duration && duration > 0) {
      const px = (pArr / duration) * width;
      ctx.strokeStyle = "#0284c7";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, height);
      ctx.stroke();
      ctx.setLineDash([]);

      // Label
      ctx.fillStyle = "#0284c7";
      ctx.font = "bold 10px monospace";
      ctx.fillText(`P-Arrival (${pArr.toFixed(1)}s)`, px + 4, 14);
    }

    // S-wave arrival marker
    if (sArr !== undefined && duration && duration > 0) {
      const sx = (sArr / duration) * width;
      ctx.strokeStyle = "#ea580c";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, height);
      ctx.stroke();
      ctx.setLineDash([]);

      // Label
      ctx.fillStyle = "#ea580c";
      ctx.font = "bold 10px monospace";
      ctx.fillText(`S-Arrival (${sArr.toFixed(1)}s)`, sx + 4, 28);
    }
  };

  useEffect(() => {
    if (!data || !data.waveform) return;

    const zPoints = data.waveform.map((p) => ({ x: p.time_sec, y: p.z_amp }));
    const nPoints = data.waveform.map((p) => ({ x: p.time_sec, y: p.n_amp }));
    const ePoints = data.waveform.map((p) => ({ x: p.time_sec, y: p.e_amp }));
    const staLtaPoints = data.waveform.map((p) => ({ x: p.time_sec, y: p.sta_lta_ratio }));

    if (canvasRefZ.current) {
      drawWaveform(
        canvasRefZ.current,
        zPoints,
        "#0284c7",
        data.p_arrival_sec,
        data.s_arrival_sec,
        data.duration_sec
      );
    }
    if (canvasRefN.current) {
      drawWaveform(
        canvasRefN.current,
        nPoints,
        "#059669",
        data.p_arrival_sec,
        data.s_arrival_sec,
        data.duration_sec
      );
    }
    if (canvasRefE.current) {
      drawWaveform(
        canvasRefE.current,
        ePoints,
        "#9333ea",
        data.p_arrival_sec,
        data.s_arrival_sec,
        data.duration_sec
      );
    }
    if (canvasRefStaLta.current) {
      const canvas = canvasRefStaLta.current;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        const width = canvas.width;
        const height = canvas.height;
        ctx.clearRect(0, 0, width, height);

        // Threshold line at ratio = 3.5
        const threshY = height - (3.5 / 15) * height;
        ctx.strokeStyle = "#dc2626";
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(0, threshY);
        ctx.lineTo(width, threshY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#dc2626";
        ctx.font = "bold 9px monospace";
        ctx.fillText("STA/LTA Trigger Threshold (3.5)", 8, threshY - 4);

        // Draw STA/LTA ratio curve
        ctx.strokeStyle = "#d97706";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let i = 0; i < staLtaPoints.length; i++) {
          const px = (i / (staLtaPoints.length - 1)) * width;
          const py = height - (Math.min(15, staLtaPoints[i].y) / 15) * height;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }
  }, [data]);

  // Audio Sonification of Waveform
  const handlePlaySonification = () => {
    if (isPlayingAudio) {
      if (audioCtxRef.current) {
        audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
      setIsPlayingAudio(false);
      return;
    }

    if (!data || !data.waveform) return;

    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      const duration = 4.0; // Play compressed 4-second sonification
      const buffer = ctx.createBuffer(1, ctx.sampleRate * duration, ctx.sampleRate);
      const channelData = buffer.getChannelData(0);

      // Map waveform to audible range (80 Hz - 400 Hz)
      const pts = data.waveform;
      for (let i = 0; i < channelData.length; i++) {
        const normIdx = Math.floor((i / channelData.length) * pts.length);
        const amp = pts[normIdx]?.z_amp || 0;
        channelData[i] = Math.max(-1, Math.min(1, amp * 1.5));
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start();
      setIsPlayingAudio(true);

      source.onended = () => {
        setIsPlayingAudio(false);
      };
    } catch (e) {
      console.warn("Web Audio API not supported", e);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }} className="fade-in">
      {/* Header Bar */}
      <div className="glass-panel" style={{ padding: "20px 26px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span style={{ fontSize: "11px", fontWeight: 800, background: "#e0f2fe", color: "#0284c7", padding: "2px 6px", borderRadius: "4px" }}>
                SEISMOLOGY INSTRUMENTATION
              </span>
              <h2 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                High-Fidelity 3-Component Seismogram & Arrival Picker
              </h2>
            </div>
            <p style={{ fontSize: "12.5px", color: "var(--text-muted)", marginTop: "4px", margin: 0 }}>
              Real-time ground acceleration waveform telemetry ($Z, N, E$) with theoretical $P$-wave, $S$-wave picks, and STA/LTA ratio triggering.
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <button
              onClick={handlePlaySonification}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                background: isPlayingAudio ? "#ef4444" : "#f0fdf4",
                border: `1px solid ${isPlayingAudio ? '#dc2626' : '#bbf7d0'}`,
                color: isPlayingAudio ? "#ffffff" : "#16a34a",
                padding: "8px 14px",
                borderRadius: "8px",
                fontSize: "12px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {isPlayingAudio ? <VolumeX size={15} /> : <Volume2 size={15} />}
              {isPlayingAudio ? "Stop Audio" : "Listen (Waveform Sonification)"}
            </button>

            <button
              onClick={fetchSeismogram}
              disabled={isLoading}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                background: "#0284c7",
                color: "#ffffff",
                border: "none",
                padding: "8px 14px",
                borderRadius: "8px",
                fontSize: "12px",
                fontWeight: 700,
                cursor: isLoading ? "not-allowed" : "pointer",
              }}
            >
              <RefreshCw size={14} className={isLoading ? "spin" : ""} />
              Recalculate
            </button>
          </div>
        </div>
      </div>

      {/* Physics Parameter Controls */}
      <div className="glass-panel" style={{ padding: "18px 24px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "14px" }}>
          <Sliders size={16} color="#0284c7" />
          <h4 style={{ fontSize: "14px", fontWeight: 700, margin: 0 }}>
            Synthetic Hypocentral Parameters & Station Selector
          </h4>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "16px" }}>
          {/* Magnitude Slider */}
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", marginBottom: "4px" }}>
              <span style={{ color: "var(--text-secondary)" }}>Magnitude (Mw):</span>
              <span style={{ fontWeight: 800, color: "#0284c7" }}>M {magnitude.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min="2.0"
              max="8.5"
              step="0.1"
              value={magnitude}
              onChange={(e) => setMagnitude(parseFloat(e.target.value))}
              style={{ width: "100%", accentColor: "#0284c7" }}
            />
          </div>

          {/* Distance Slider */}
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", marginBottom: "4px" }}>
              <span style={{ color: "var(--text-secondary)" }}>Hypocentral Distance:</span>
              <span style={{ fontWeight: 800, color: "#059669" }}>{distanceKm} km</span>
            </div>
            <input
              type="range"
              min="10"
              max="500"
              step="5"
              value={distanceKm}
              onChange={(e) => setDistanceKm(parseFloat(e.target.value))}
              style={{ width: "100%", accentColor: "#059669" }}
            />
          </div>

          {/* Depth Slider */}
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", marginBottom: "4px" }}>
              <span style={{ color: "var(--text-secondary)" }}>Focal Depth:</span>
              <span style={{ fontWeight: 800, color: "#d97706" }}>{depthKm} km</span>
            </div>
            <input
              type="range"
              min="2"
              max="200"
              step="2"
              value={depthKm}
              onChange={(e) => setDepthKm(parseFloat(e.target.value))}
              style={{ width: "100%", accentColor: "#d97706" }}
            />
          </div>

          {/* Station Selector */}
          <div>
            <label style={{ fontSize: "12px", color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
              Seismograph Station:
            </label>
            <select
              value={stationCode}
              onChange={(e) => setStationCode(e.target.value)}
              style={{
                width: "100%",
                padding: "6px 10px",
                borderRadius: "6px",
                border: "1px solid var(--border-subtle)",
                fontSize: "12px",
                background: "#ffffff",
                fontWeight: 600,
              }}
            >
              <option value="IU.MAJO">IU.MAJO - Matsushiro, Japan</option>
              <option value="CI.PAS">CI.PAS - Pasadena, California</option>
              <option value="IU.ANMO">IU.ANMO - Albuquerque, USA</option>
              <option value="II.WRAB">II.WRAB - Tennant Creek, Australia</option>
              <option value="GE.WLF">GE.WLF - Walferdange, Europe</option>
            </select>
          </div>
        </div>
      </div>

      {/* Physics KPI Summary Row */}
      {data && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "14px" }}>
          <div className="glass-panel" style={{ padding: "14px 18px", borderLeft: "4px solid #0284c7" }}>
            <div style={{ fontSize: "11px", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 700 }}>
              P-Wave Arrival (Vp ~ 6.2 km/s)
            </div>
            <div style={{ fontSize: "20px", fontWeight: 800, color: "#0284c7", marginTop: "4px" }}>
              +{data.p_arrival_sec.toFixed(2)}s
            </div>
            <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "2px" }}>
              Primary compressional body wave
            </div>
          </div>

          <div className="glass-panel" style={{ padding: "14px 18px", borderLeft: "4px solid #ea580c" }}>
            <div style={{ fontSize: "11px", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 700 }}>
              S-Wave Arrival (Vs ~ 3.5 km/s)
            </div>
            <div style={{ fontSize: "20px", fontWeight: 800, color: "#ea580c", marginTop: "4px" }}>
              +{data.s_arrival_sec.toFixed(2)}s
            </div>
            <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "2px" }}>
              Secondary shear wave
            </div>
          </div>

          <div className="glass-panel" style={{ padding: "14px 18px", borderLeft: "4px solid #8b5cf6" }}>
            <div style={{ fontSize: "11px", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 700 }}>
              S-P Time Lag (Δt)
            </div>
            <div style={{ fontSize: "20px", fontWeight: 800, color: "#8b5cf6", marginTop: "4px" }}>
              {data.sp_lag_sec.toFixed(2)}s
            </div>
            <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "2px" }}>
              Wadati Distance: ~{(data.sp_lag_sec * 8.0).toFixed(0)} km
            </div>
          </div>

          <div className="glass-panel" style={{ padding: "14px 18px", borderLeft: "4px solid #dc2626" }}>
            <div style={{ fontSize: "11px", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 700 }}>
              Peak Ground Accel (PGA)
            </div>
            <div style={{ fontSize: "20px", fontWeight: 800, color: "#dc2626", marginTop: "4px" }}>
              {data.pga_cms2.toFixed(1)} cm/s²
            </div>
            <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "2px" }}>
              {data.pga_percent_g.toFixed(2)}% g &bull; MMI {data.mmi_roman}
            </div>
          </div>
        </div>
      )}

      {/* 3-Component Waveform Canvases */}
      <div className="glass-panel" style={{ padding: "20px 24px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h4 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
              3-Axis Seismogram Channels: {data?.station_name || stationCode}
            </h4>
            <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
              Horizontal axis represents seconds elapsed from origin timestamp (0.0s). Vertical axis represents ground velocity.
            </span>
          </div>

          {/* Channel Filter Buttons */}
          <div style={{ display: "flex", gap: "6px" }}>
            {(["ALL", "Z", "N", "E"] as const).map((ch) => (
              <button
                key={ch}
                onClick={() => setActiveChannel(ch)}
                style={{
                  padding: "4px 10px",
                  fontSize: "11px",
                  fontWeight: 700,
                  borderRadius: "6px",
                  border: "1px solid var(--border-subtle)",
                  background: activeChannel === ch ? "#0284c7" : "#ffffff",
                  color: activeChannel === ch ? "#ffffff" : "var(--text-secondary)",
                  cursor: "pointer",
                }}
              >
                {ch === "ALL" ? "All 3 Axes" : `Channel ${ch}`}
              </button>
            ))}
          </div>
        </div>

        {/* Channel Z (Vertical) */}
        {(activeChannel === "ALL" || activeChannel === "Z") && (
          <div style={{ marginBottom: "16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", fontWeight: 700, color: "#0284c7", marginBottom: "4px" }}>
              <span>Vertical Component (Z - Up/Down Compression)</span>
              <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>Best for P-wave identification</span>
            </div>
            <div style={{ background: "#ffffff", border: "1px solid var(--border-subtle)", borderRadius: "8px", overflow: "hidden" }}>
              <canvas ref={canvasRefZ} width={880} height={110} style={{ width: "100%", height: "110px", display: "block" }} />
            </div>
          </div>
        )}

        {/* Channel N (North-South Horizontal) */}
        {(activeChannel === "ALL" || activeChannel === "N") && (
          <div style={{ marginBottom: "16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", fontWeight: 700, color: "#059669", marginBottom: "4px" }}>
              <span>Horizontal Component (N - North/South Shear)</span>
              <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>Pronounced S-wave & Rayleigh wave motion</span>
            </div>
            <div style={{ background: "#ffffff", border: "1px solid var(--border-subtle)", borderRadius: "8px", overflow: "hidden" }}>
              <canvas ref={canvasRefN} width={880} height={110} style={{ width: "100%", height: "110px", display: "block" }} />
            </div>
          </div>
        )}

        {/* Channel E (East-West Horizontal) */}
        {(activeChannel === "ALL" || activeChannel === "E") && (
          <div style={{ marginBottom: "16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", fontWeight: 700, color: "#9333ea", marginBottom: "4px" }}>
              <span>Horizontal Component (E - East/West Shear)</span>
              <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>Love wave & transverse ground displacement</span>
            </div>
            <div style={{ background: "#ffffff", border: "1px solid var(--border-subtle)", borderRadius: "8px", overflow: "hidden" }}>
              <canvas ref={canvasRefE} width={880} height={110} style={{ width: "100%", height: "110px", display: "block" }} />
            </div>
          </div>
        )}

        {/* STA/LTA Trigger Ratio Trace */}
        <div style={{ marginTop: "20px", paddingTop: "16px", borderTop: "1px solid var(--border-subtle)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", fontWeight: 700, color: "#d97706", marginBottom: "4px" }}>
            <span>Automated Trigger: Short-Term Average / Long-Term Average (STA/LTA Ratio)</span>
            <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>STA = 0.8s, LTA = 4.0s</span>
          </div>
          <div style={{ background: "#ffffff", border: "1px solid var(--border-subtle)", borderRadius: "8px", overflow: "hidden" }}>
            <canvas ref={canvasRefStaLta} width={880} height={80} style={{ width: "100%", height: "80px", display: "block" }} />
          </div>
        </div>
      </div>
    </div>
  );
};
