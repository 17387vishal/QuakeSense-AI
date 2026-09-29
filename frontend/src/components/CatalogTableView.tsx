import React, { useState } from "react";
import { Search, RefreshCw, Filter, ExternalLink } from "lucide-react";
import type { EarthquakeItem } from "./EarthquakeMap";

interface CatalogTableViewProps {
  earthquakes: EarthquakeItem[];
  onSelectEvent: (event: EarthquakeItem) => void;
  onTriggerIngest: () => Promise<void>;
  isIngesting: boolean;
}

export const CatalogTableView: React.FC<CatalogTableViewProps> = ({
  earthquakes,
  onSelectEvent,
  onTriggerIngest,
  isIngesting,
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [minMagnitude, setMinMagnitude] = useState<number>(2.5);

  const filtered = earthquakes.filter((eq) => {
    const matchesSearch =
      !searchTerm ||
      (eq.place && eq.place.toLowerCase().includes(searchTerm.toLowerCase())) ||
      eq.event_id.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesMag = eq.magnitude >= minMagnitude;
    return matchesSearch && matchesMag;
  });

  const getMagColor = (mag: number) => {
    if (mag >= 6.0) return "#dc2626";
    if (mag >= 5.0) return "#ea580c";
    if (mag >= 4.0) return "#d97706";
    return "#0284c7";
  };

  const getMagBg = (mag: number) => {
    if (mag >= 6.0) return "#fef2f2";
    if (mag >= 5.0) return "#fff7ed";
    if (mag >= 4.0) return "#fffbeb";
    return "#e0f2fe";
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }} className="fade-in">
      {/* Control Toolbar */}
      <div
        className="glass-panel"
        style={{
          padding: "16px 20px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "16px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px", flex: 1, minWidth: "260px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              background: "#ffffff",
              border: "1px solid var(--border-subtle)",
              borderRadius: "8px",
              padding: "8px 12px",
              width: "100%",
              maxWidth: "360px",
              boxShadow: "var(--shadow-sm)",
            }}
          >
            <Search size={16} color="var(--text-muted)" />
            <input
              type="text"
              placeholder="Search by location (e.g. Hawaii, Tonga, Japan)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                background: "transparent",
                border: "none",
                outline: "none",
                color: "var(--text-primary)",
                fontSize: "13px",
                width: "100%",
              }}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "13px", color: "var(--text-secondary)" }}>
            <Filter size={15} />
            <span>Min Mag: <b>M {minMagnitude.toFixed(1)}</b></span>
            <input
              type="range"
              min="2.5"
              max="6.5"
              step="0.1"
              value={minMagnitude}
              onChange={(e) => setMinMagnitude(parseFloat(e.target.value))}
              style={{ width: "120px", accentColor: "#0284c7", cursor: "pointer" }}
            />
          </div>
        </div>

        <button
          onClick={onTriggerIngest}
          disabled={isIngesting}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            background: "#0284c7",
            border: "1px solid #0369a1",
            color: "#ffffff",
            padding: "8px 18px",
            borderRadius: "8px",
            fontSize: "13px",
            fontWeight: 700,
            cursor: isIngesting ? "not-allowed" : "pointer",
            boxShadow: "0 2px 6px rgba(2, 132, 199, 0.3)",
            opacity: isIngesting ? 0.7 : 1,
            transition: "all 0.15s ease",
          }}
        >
          <RefreshCw size={14} className={isIngesting ? "spin" : ""} />
          {isIngesting ? "Syncing USGS ComCat..." : "Live USGS Sync"}
        </button>
      </div>

      {/* Catalog Table */}
      <div className="glass-panel" style={{ padding: "0", overflow: "hidden" }}>
        <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)" }}>
            Recorded Seismic Events ({filtered.length} matching)
          </h3>
          <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
            Total Catalog: {earthquakes.length} events
          </span>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "13px" }}>
            <thead>
              <tr style={{ background: "#faf8f5", borderBottom: "2px solid var(--border-subtle)", color: "var(--text-secondary)" }}>
                <th style={{ padding: "12px 16px", fontWeight: 700 }}>Magnitude</th>
                <th style={{ padding: "12px 16px", fontWeight: 700 }}>Location / Epicenter</th>
                <th style={{ padding: "12px 16px", fontWeight: 700 }}>Focal Depth</th>
                <th style={{ padding: "12px 16px", fontWeight: 700 }}>Coordinates</th>
                <th style={{ padding: "12px 16px", fontWeight: 700 }}>Timestamp (UTC)</th>
                <th style={{ padding: "12px 16px", fontWeight: 700, textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, 100).map((eq) => {
                const color = getMagColor(eq.magnitude);
                const bg = getMagBg(eq.magnitude);

                return (
                  <tr
                    key={eq.event_id}
                    style={{
                      borderBottom: "1px solid var(--border-subtle)",
                      transition: "background 0.1s ease",
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = "#faf8f5")}
                    onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                  >
                    <td style={{ padding: "12px 16px" }}>
                      <span
                        style={{
                          padding: "4px 8px",
                          borderRadius: "6px",
                          fontWeight: 800,
                          fontSize: "12.5px",
                          color: color,
                          background: bg,
                          border: `1px solid ${color}30`,
                          fontFamily: "var(--font-mono)",
                        }}
                      >
                        M {eq.magnitude.toFixed(1)} {eq.magnitude_type ? eq.magnitude_type.toUpperCase() : ""}
                      </span>
                    </td>
                    <td style={{ padding: "12px 16px", fontWeight: 600, color: "var(--text-primary)" }}>
                      {eq.place || "Unknown Location"}
                    </td>
                    <td style={{ padding: "12px 16px", color: "var(--text-secondary)" }}>
                      {eq.depth_km.toFixed(1)} km
                    </td>
                    <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono)", fontSize: "12px", color: "var(--text-muted)" }}>
                      {eq.latitude.toFixed(2)}°, {eq.longitude.toFixed(2)}°
                    </td>
                    <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-secondary)" }}>
                      {new Date(eq.timestamp_utc).toUTCString()}
                    </td>
                    <td style={{ padding: "12px 16px", textAlign: "right" }}>
                      <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                        <button
                          onClick={() => onSelectEvent(eq)}
                          style={{
                            background: "#e0f2fe",
                            border: "1px solid #bae6fd",
                            color: "#0284c7",
                            padding: "4px 10px",
                            borderRadius: "5px",
                            fontSize: "11px",
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          Focus Map
                        </button>
                        {eq.event_url && (
                          <a
                            href={eq.event_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              color: "var(--text-muted)",
                              display: "flex",
                              alignItems: "center",
                              padding: "4px",
                            }}
                            title="Open USGS ComCat event page"
                          >
                            <ExternalLink size={14} />
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
