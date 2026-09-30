import React, { useState, useEffect, useCallback } from "react";
import {
  Waves,
  ShieldCheck,
  Anchor,
  RefreshCw,
} from "lucide-react";

interface CoastalHarbor {
  name: string;
  country: string;
  latitude: number;
  longitude: number;
  distance_km: number;
  travel_time_min: number;
  estimated_arrival_utc: string;
  estimated_height_meters: number;
  threat_level: string;
  evacuation_zone_elevation_m: number;
}

interface TsunamiData {
  is_oceanic_or_coastal: boolean;
  depth_km: number;
  magnitude: number;
  deep_ocean_speed_kmh: number;
  tsunami_threat_code: string;
  tsunami_threat_title: string;
  threat_color: string;
  deep_ocean_wave_height_m: number;
  shoaling_coastal_factor: number;
  estimated_runup_max_m: number;
  origin_epicenter: { latitude: number; longitude: number };
  threatened_coastal_harbors: CoastalHarbor[];
  evacuation_directives: string[];
  disclaimer: string;
}

export const TsunamiRiskView: React.FC = () => {
  const [lat, setLat] = useState<number>(38.297);
  const [lon, setLon] = useState<number>(142.372);
  const [magnitude, setMagnitude] = useState<number>(7.9);
  const [depthKm, setDepthKm] = useState<number>(24.0);
  const [data, setData] = useState<TsunamiData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const fetchTsunamiEvaluation = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(
        `/api/tsunami/evaluate?latitude=${lat}&longitude=${lon}&magnitude=${magnitude}&depth_km=${depthKm}`
      );
      if (res.ok) {
        const json: TsunamiData = await res.json();
        setData(json);
      }
    } catch (e) {
      console.error("Tsunami evaluation fetch error:", e);
    } finally {
      setIsLoading(false);
    }
  }, [lat, lon, magnitude, depthKm]);

  useEffect(() => {
    fetchTsunamiEvaluation();
  }, [fetchTsunamiEvaluation]);

  const loadScenario = (presetLat: number, presetLon: number, presetMag: number, presetDepth: number) => {
    setLat(presetLat);
    setLon(presetLon);
    setMagnitude(presetMag);
    setDepthKm(presetDepth);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }} className="fade-in">
      {/* Header Panel */}
      <div className="glass-panel" style={{ padding: "20px 26px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span style={{ fontSize: "11px", fontWeight: 800, background: "#e0f2fe", color: "#0284c7", padding: "2px 6px", borderRadius: "4px" }}>
                COASTAL OCEANOGRAPHY & BATHYMETRY
              </span>
              <h2 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                Tsunami Propagation Velocity & Coastal Inundation Vector
              </h2>
            </div>
            <p style={{ fontSize: "12.5px", color: "var(--text-muted)", marginTop: "4px", margin: 0 }}>
              Shallow-water gravity wave physics: <code style={{ background: "#f1f5f9", padding: "2px 6px", borderRadius: "4px" }}>v = √(g &times; d)</code> & Green's law coastal shoaling amplification.
            </p>
          </div>

          <button
            onClick={fetchTsunamiEvaluation}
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
            Recompute Propagation
          </button>
        </div>
      </div>

      {/* Preset Subduction Megathrust Scenarios */}
      <div className="glass-panel" style={{ padding: "16px 22px" }}>
        <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", marginBottom: "8px" }}>
          Quick Scenario Presets:
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button
            onClick={() => loadScenario(38.297, 142.372, 7.9, 24.0)}
            style={{
              padding: "6px 12px",
              borderRadius: "6px",
              border: "1px solid var(--border-subtle)",
              background: lat === 38.297 ? "#0284c7" : "#ffffff",
              color: lat === 38.297 ? "#ffffff" : "var(--text-primary)",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Japan Trench (Off Miyagi M7.9)
          </button>
          <button
            onClick={() => loadScenario(33.2, 136.0, 8.2, 18.0)}
            style={{
              padding: "6px 12px",
              borderRadius: "6px",
              border: "1px solid var(--border-subtle)",
              background: lat === 33.2 ? "#0284c7" : "#ffffff",
              color: lat === 33.2 ? "#ffffff" : "var(--text-primary)",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Nankai Trough Megathrust (M8.2)
          </button>
          <button
            onClick={() => loadScenario(45.5, -125.0, 8.5, 20.0)}
            style={{
              padding: "6px 12px",
              borderRadius: "6px",
              border: "1px solid var(--border-subtle)",
              background: lat === 45.5 ? "#0284c7" : "#ffffff",
              color: lat === 45.5 ? "#ffffff" : "var(--text-primary)",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Cascadia Subduction (Pacific NW M8.5)
          </button>
          <button
            onClick={() => loadScenario(-33.1, -71.8, 7.7, 28.0)}
            style={{
              padding: "6px 12px",
              borderRadius: "6px",
              border: "1px solid var(--border-subtle)",
              background: lat === -33.1 ? "#0284c7" : "#ffffff",
              color: lat === -33.1 ? "#ffffff" : "var(--text-primary)",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Chile-Peru Trench (Valparaiso M7.7)
          </button>
        </div>
      </div>

      {/* Threat Status Alert Banner */}
      {data && (
        <div
          style={{
            padding: "16px 22px",
            borderRadius: "10px",
            background: `${data.threat_color}12`,
            border: `1.5px solid ${data.threat_color}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "14px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <div
              style={{
                width: "44px",
                height: "44px",
                borderRadius: "10px",
                background: data.threat_color,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#ffffff",
              }}
            >
              <Waves size={24} />
            </div>
            <div>
              <div style={{ fontSize: "16px", fontWeight: 800, color: data.threat_color }}>
                {data.tsunami_threat_title}
              </div>
              <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px" }}>
                Deep Ocean Propagation Speed: <b>{data.deep_ocean_speed_kmh} km/h</b> &bull; Shoaling Amplification Factor: <b>{data.shoaling_coastal_factor}&times;</b>
              </div>
            </div>
          </div>

          <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: "11px", color: "var(--text-muted)", textTransform: "uppercase" }}>Estimated Max Run-up</div>
              <div style={{ fontSize: "18px", fontWeight: 800, color: data.threat_color }}>
                {data.estimated_runup_max_m.toFixed(1)} meters
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Physics KPI Metrics Row */}
      {data && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "14px" }}>
          <div className="glass-panel" style={{ padding: "14px 18px" }}>
            <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>
              Deep Basin Wave Speed (v)
            </div>
            <div style={{ fontSize: "20px", fontWeight: 800, color: "#0284c7", marginTop: "4px" }}>
              {data.deep_ocean_speed_kmh} km/h
            </div>
            <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "2px" }}>
              Comparable to commercial jetliner cruise speed
            </div>
          </div>

          <div className="glass-panel" style={{ padding: "14px 18px" }}>
            <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>
              Open-Ocean Amplitude (H_deep)
            </div>
            <div style={{ fontSize: "20px", fontWeight: 800, color: "#059669", marginTop: "4px" }}>
              {data.deep_ocean_wave_height_m} meters
            </div>
            <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "2px" }}>
              Barely perceptible in deep water (&gt; 3,000m)
            </div>
          </div>

          <div className="glass-panel" style={{ padding: "14px 18px" }}>
            <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>
              Shoaling Multiplier (H_coast)
            </div>
            <div style={{ fontSize: "20px", fontWeight: 800, color: "#d97706", marginTop: "4px" }}>
              {data.shoaling_coastal_factor} &times;
            </div>
            <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "2px" }}>
              Kinetic energy compressed as depth shoals
            </div>
          </div>

          <div className="glass-panel" style={{ padding: "14px 18px" }}>
            <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>
              Max Shoreline Run-Up
            </div>
            <div style={{ fontSize: "20px", fontWeight: 800, color: "#dc2626", marginTop: "4px" }}>
              {data.estimated_runup_max_m} meters
            </div>
            <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "2px" }}>
              Vertical reach above mean high water
            </div>
          </div>
        </div>
      )}

      {/* Threatened Coastal Harbors Table */}
      {data && data.threatened_coastal_harbors.length > 0 && (
        <div className="glass-panel" style={{ padding: "20px 24px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "14px" }}>
            <Anchor size={16} color="#0284c7" />
            <h4 style={{ fontSize: "15px", fontWeight: 800, margin: 0 }}>
              Coastal Harbors & Estimated Arrival Times (ETA)
            </h4>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
              <thead>
                <tr style={{ background: "#f8fafc", borderBottom: "1px solid var(--border-subtle)", textAlign: "left" }}>
                  <th style={{ padding: "10px 12px", color: "var(--text-secondary)" }}>Harbor / Port</th>
                  <th style={{ padding: "10px 12px", color: "var(--text-secondary)" }}>Distance</th>
                  <th style={{ padding: "10px 12px", color: "var(--text-secondary)" }}>Travel Time (ETA)</th>
                  <th style={{ padding: "10px 12px", color: "var(--text-secondary)" }}>Est. Inundation Wave</th>
                  <th style={{ padding: "10px 12px", color: "var(--text-secondary)" }}>Evac Elevation</th>
                  <th style={{ padding: "10px 12px", color: "var(--text-secondary)" }}>Threat Status</th>
                </tr>
              </thead>
              <tbody>
                {data.threatened_coastal_harbors.map((h, i) => (
                  <tr key={i} style={{ borderBottom: "1px solid #f1f5f9" }}>
                    <td style={{ padding: "10px 12px", fontWeight: 700, color: "var(--text-primary)" }}>
                      {h.name} <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>({h.country})</span>
                    </td>
                    <td style={{ padding: "10px 12px", fontFamily: "var(--font-mono)" }}>
                      {h.distance_km} km
                    </td>
                    <td style={{ padding: "10px 12px", fontWeight: 700, color: "#0284c7", fontFamily: "var(--font-mono)" }}>
                      {h.estimated_arrival_utc} ({h.travel_time_min}m)
                    </td>
                    <td style={{ padding: "10px 12px", fontWeight: 700, color: h.estimated_height_meters >= 1.5 ? "#dc2626" : "#d97706" }}>
                      {h.estimated_height_meters.toFixed(2)} m
                    </td>
                    <td style={{ padding: "10px 12px" }}>
                      &ge; {h.evacuation_zone_elevation_m}m above sea level
                    </td>
                    <td style={{ padding: "10px 12px" }}>
                      <span
                        style={{
                          fontSize: "10px",
                          fontWeight: 800,
                          padding: "2px 7px",
                          borderRadius: "4px",
                          background:
                            h.threat_level === "EVACUATE_IMMEDIATELY"
                              ? "#fee2e2"
                              : h.threat_level === "COASTAL_ADVISORY"
                              ? "#fef3c7"
                              : "#e0f2fe",
                          color:
                            h.threat_level === "EVACUATE_IMMEDIATELY"
                              ? "#dc2626"
                              : h.threat_level === "COASTAL_ADVISORY"
                              ? "#d97706"
                              : "#0284c7",
                        }}
                      >
                        {h.threat_level}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Civil Defense Directives */}
      {data && (
        <div className="glass-panel" style={{ padding: "20px 24px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
            <ShieldCheck size={16} color="#059669" />
            <h4 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
              Official Coastal Evacuation Protocol
            </h4>
          </div>
          <ul style={{ margin: 0, paddingLeft: "20px", fontSize: "12.5px", color: "var(--text-secondary)", lineHeight: "1.8" }}>
            {data.evacuation_directives.map((dir, idx) => (
              <li key={idx} style={{ marginBottom: "4px" }}>
                <b>{dir.split(":")[0]}:</b> {dir.split(":").slice(1).join(":")}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
