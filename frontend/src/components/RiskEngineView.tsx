import React, { useState } from "react";
import { Cpu, CheckCircle2 } from "lucide-react";

export interface RegionalRiskItem {
  region_code: string;
  region_name: string;
  risk_score: number;
  risk_level: string;
  forecast_horizon_days: number;
  magnitude_threshold: number;
  active_cell_count: number;
  dominant_factors: string[];
  last_updated_utc: string;
}

interface RiskEngineViewProps {
  risks: RegionalRiskItem[];
}

export const RiskEngineView: React.FC<RiskEngineViewProps> = ({ risks }) => {
  const [selectedRegion, setSelectedRegion] = useState<RegionalRiskItem | null>(
    risks[0] || null
  );

  // Fallback defaults if API not yet populated
  const displayRisks = risks.length > 0 ? risks : [
    {
      region_code: "california_saf",
      region_name: "California - San Andreas Fault System",
      risk_score: 0.28,
      risk_level: "MODERATE",
      forecast_horizon_days: 7,
      magnitude_threshold: 4.5,
      active_cell_count: 12,
      dominant_factors: [
        "Moderate micro-seismicity rate (14 events in 7d window)",
        "Gutenberg-Richter b-value depression (b = 0.84)",
        "Active strike-slip shear strain along Pacific/North American boundary"
      ],
      last_updated_utc: new Date().toISOString(),
    },
    {
      region_code: "japan_honshu",
      region_name: "Japan - Honshu Subduction Arc",
      risk_score: 0.64,
      risk_level: "HIGH",
      forecast_horizon_days: 7,
      magnitude_threshold: 4.5,
      active_cell_count: 18,
      dominant_factors: [
        "Elevated cluster frequency along Japan Trench subduction zone",
        "Recent moderate event swarm (M 5.2 nearby)",
        "Apparent seismic energy release log₁₀(E) elevated at 14.8 J"
      ],
      last_updated_utc: new Date().toISOString(),
    },
    {
      region_code: "cascadia_subduction",
      region_name: "Cascadia Subduction Zone",
      risk_score: 0.15,
      risk_level: "LOW",
      forecast_horizon_days: 7,
      magnitude_threshold: 4.5,
      active_cell_count: 10,
      dominant_factors: [
        "Episodic tremor and slip quiescence period",
        "Baseline background micro-seismicity (2 events)",
        "Deep mantle interface locked state"
      ],
      last_updated_utc: new Date().toISOString(),
    }
  ];

  const currentSelection = selectedRegion || displayRisks[0];

  const getRiskColor = (level: string) => {
    switch (level.toUpperCase()) {
      case "SEVERE": return "#dc2626";
      case "HIGH": return "#ea580c";
      case "MODERATE": return "#d97706";
      default: return "#059669";
    }
  };

  const getRiskBadgeClass = (level: string) => {
    switch (level.toUpperCase()) {
      case "SEVERE": return "badge-severe";
      case "HIGH": return "badge-high";
      case "MODERATE": return "badge-mod";
      default: return "badge-low";
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }} className="fade-in">
      {/* Overview Banner */}
      <div
        className="glass-panel"
        style={{
          padding: "20px 24px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "16px",
          borderLeft: "4px solid #0284c7",
        }}
      >
        <div>
          <h2 style={{ fontSize: "18px", fontWeight: 700, color: "var(--text-primary)" }}>
            AI Regional Seismic Risk Estimator
          </h2>
          <p style={{ color: "var(--text-secondary)", fontSize: "13px", marginTop: "4px" }}>
            Multi-horizon probability models (XGBoost v1.0.0) evaluating foreshock cluster rates, energy release, and Gutenberg-Richter scaling.
          </p>
        </div>
        <div style={{ display: "flex", gap: "10px" }}>
          <span
            style={{
              padding: "6px 12px",
              borderRadius: "6px",
              background: "#e0f2fe",
              color: "#0284c7",
              fontSize: "12px",
              fontWeight: 700,
              display: "flex",
              alignItems: "center",
              gap: "6px",
              border: "1px solid #bae6fd",
            }}
          >
            <Cpu size={14} /> Active Model: XGBoost v1.0.0
          </span>
          <span
            style={{
              padding: "6px 12px",
              borderRadius: "6px",
              background: "#f5f3ff",
              color: "#7c3aed",
              fontSize: "12px",
              fontWeight: 700,
              border: "1px solid #ddd6fe",
            }}
          >
            Horizon: 7 Days
          </span>
        </div>
      </div>

      {/* Regional Risk Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "20px" }}>
        {displayRisks.map((item) => {
          const color = getRiskColor(item.risk_level);
          const badgeClass = getRiskBadgeClass(item.risk_level);
          const isSelected = currentSelection.region_code === item.region_code;
          const pct = Math.round(item.risk_score * 100);

          return (
            <div
              key={item.region_code}
              className="glass-panel"
              onClick={() => setSelectedRegion(item)}
              style={{
                padding: "22px",
                cursor: "pointer",
                borderColor: isSelected ? "#0284c7" : "var(--border-subtle)",
                boxShadow: isSelected ? "0 4px 20px -2px rgba(2, 132, 199, 0.18)" : undefined,
                transition: "all 0.2s ease",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "12px" }}>
                <div>
                  <h3 style={{ fontSize: "16px", fontWeight: 700, color: "var(--text-primary)" }}>
                    {item.region_name}
                  </h3>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                    {item.region_code}
                  </span>
                </div>
                <span
                  className={badgeClass}
                  style={{
                    padding: "4px 10px",
                    borderRadius: "6px",
                    fontSize: "12px",
                    fontWeight: 700,
                  }}
                >
                  {item.risk_level}
                </span>
              </div>

              {/* Probability Bar */}
              <div style={{ margin: "16px 0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", marginBottom: "6px" }}>
                  <span style={{ color: "var(--text-secondary)", fontWeight: 500 }}>Probabilistic Risk Index</span>
                  <span style={{ fontWeight: 800, color: color, fontSize: "15px" }}>{pct}%</span>
                </div>
                <div style={{ width: "100%", height: "8px", background: "#f4efe8", borderRadius: "4px", overflow: "hidden" }}>
                  <div
                    style={{
                      width: `${pct}%`,
                      height: "100%",
                      background: `linear-gradient(90deg, ${color}aa, ${color})`,
                      borderRadius: "4px",
                    }}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", color: "var(--text-muted)", marginTop: "14px", borderTop: "1px solid var(--border-subtle)", paddingTop: "12px" }}>
                <span>Threshold: M &ge; {item.magnitude_threshold.toFixed(1)}</span>
                <span>Active Cells: {item.active_cell_count}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Region Detailed Drilldown */}
      {currentSelection && (
        <div className="glass-panel" style={{ padding: "24px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "12px" }}>
            <div>
              <h3 style={{ fontSize: "18px", fontWeight: 700, color: "var(--text-primary)" }}>
                Risk Attribution & Dominant Drivers: {currentSelection.region_name}
              </h3>
              <p style={{ color: "var(--text-secondary)", fontSize: "13px", marginTop: "2px" }}>
                TreeSHAP feature attributions mapped to physical seismicity features
              </p>
            </div>
            <div
              style={{
                fontSize: "13px",
                fontWeight: 700,
                color: getRiskColor(currentSelection.risk_level),
                background: "#faf8f5",
                border: "1px solid var(--border-subtle)",
                padding: "6px 14px",
                borderRadius: "6px",
              }}
            >
              Estimated P(M &ge; 4.5): {(currentSelection.risk_score * 100).toFixed(1)}%
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "16px" }}>
            {currentSelection.dominant_factors.map((factor, idx) => (
              <div
                key={idx}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  padding: "12px 16px",
                  background: "#faf8f5",
                  borderRadius: "8px",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <CheckCircle2 size={16} color="#0284c7" />
                <span style={{ fontSize: "14px", color: "var(--text-primary)", fontWeight: 500 }}>{factor}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
