import React, { useEffect, useRef, useState, useCallback } from "react";
import Globe from "globe.gl";
import { Maximize2, Minimize2, RotateCcw, Layers } from "lucide-react";

export interface EarthquakeItem {
  id?: number;
  event_id: string;
  latitude: number;
  longitude: number;
  depth_km: number;
  magnitude: number;
  magnitude_type?: string;
  place?: string;
  timestamp_utc: string;
  event_url?: string;
}

interface EarthquakeGlobeProps {
  earthquakes: EarthquakeItem[];
  selectedEvent?: EarthquakeItem | null;
  onSelectEvent?: (event: EarthquakeItem) => void;
}

function getMagColor(mag: number): string {
  if (mag >= 6.0) return "#ef4444";
  if (mag >= 5.0) return "#f97316";
  if (mag >= 4.0) return "#eab308";
  return "#38bdf8";
}

function getMagRingColor(mag: number): string {
  if (mag >= 6.0) return "rgba(239,68,68,0.3)";
  if (mag >= 5.0) return "rgba(249,115,22,0.3)";
  if (mag >= 4.0) return "rgba(234,179,8,0.25)";
  return "rgba(56,189,248,0.2)";
}

export const EarthquakeGlobe: React.FC<EarthquakeGlobeProps> = ({
  earthquakes,
  selectedEvent,
  onSelectEvent,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const globeRef = useRef<ReturnType<typeof Globe> | null>(null);
  const [minMagFilter, setMinMagFilter] = useState<number>(0);
  const [isExpanded, setIsExpanded] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [globeStyle, setGlobeStyle] = useState<"dark" | "blue" | "natural">("dark");

  const GLOBE_IMAGES: Record<string, string> = {
    dark: "//unpkg.com/three-globe/example/img/earth-night.jpg",
    blue: "//unpkg.com/three-globe/example/img/earth-blue-marble.jpg",
    natural: "//unpkg.com/three-globe/example/img/earth-day.jpg",
  };

  const visibleQuakes = earthquakes.filter(
    (eq) => (Number(eq.magnitude) || 0) >= minMagFilter
  );

  useEffect(() => {
    if (!containerRef.current) return;

    const globe = Globe({ animateIn: true })(containerRef.current)
      .globeImageUrl(GLOBE_IMAGES[globeStyle])
      .bumpImageUrl("//unpkg.com/three-globe/example/img/earth-topology.png")
      .backgroundImageUrl("//unpkg.com/three-globe/example/img/night-sky.png")
      .pointOfView({ lat: 20, lng: 0, altitude: 2.5 })
      .atmosphereColor("#3b82f6")
      .atmosphereAltitude(0.25);

    globe.controls().autoRotate = autoRotate;
    globe.controls().autoRotateSpeed = 0.4;
    globe.controls().enableDamping = true;
    globe.controls().dampingFactor = 0.1;

    globeRef.current = globe;

    const handleResize = () => {
      if (containerRef.current && globeRef.current) {
        const w = containerRef.current.clientWidth;
        const h = containerRef.current.clientHeight;
        globeRef.current.width(w).height(h);
      }
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(containerRef.current);
    setTimeout(handleResize, 100);

    return () => {
      resizeObserver.disconnect();
      if (globeRef.current) {
        globeRef.current._destructor?.();
        globeRef.current = null;
      }
      if (containerRef.current) {
        containerRef.current.innerHTML = "";
      }
    };
  }, []);

  useEffect(() => {
    if (!globeRef.current) return;
    globeRef.current.globeImageUrl(GLOBE_IMAGES[globeStyle]);
  }, [globeStyle]);

  useEffect(() => {
    if (!globeRef.current) return;
    globeRef.current.controls().autoRotate = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    if (!globeRef.current) return;

    const pointData = visibleQuakes.map((eq) => ({
      lat: Number(eq.latitude),
      lng: Number(eq.longitude),
      magnitude: Number(eq.magnitude) || 3.0,
      color: getMagColor(Number(eq.magnitude) || 3),
      ringColor: getMagRingColor(Number(eq.magnitude) || 3),
      place: eq.place || "Unknown",
      depth: eq.depth_km,
      time: eq.timestamp_utc,
      eq,
    }));

    globeRef.current
      .pointsData(pointData)
      .pointLat((d: any) => d.lat)
      .pointLng((d: any) => d.lng)
      .pointColor((d: any) => d.color)
      .pointAltitude((d: any) => Math.max(0.01, (d.magnitude - 2) * 0.04))
      .pointRadius((d: any) => Math.max(0.15, (d.magnitude - 2) * 0.22))
      .pointLabel(
        (d: any) =>
          `<div style="background:rgba(15,23,42,0.92);backdrop-filter:blur(12px);color:#f1f5f9;padding:10px 14px;border-radius:10px;font-family:Inter,system-ui,sans-serif;font-size:13px;border:1px solid rgba(100,116,139,0.3);min-width:180px;box-shadow:0 8px 32px rgba(0,0,0,0.3)">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
              <span style="background:${d.color};color:#fff;font-weight:800;padding:3px 8px;border-radius:6px;font-size:14px">M${d.magnitude.toFixed(1)}</span>
              <span style="font-size:11px;color:#94a3b8">Depth: ${Number(d.depth).toFixed(1)} km</span>
            </div>
            <div style="font-weight:600;margin-bottom:4px">${d.place}</div>
            <div style="font-size:11px;color:#64748b">${new Date(d.time).toUTCString()}</div>
          </div>`
      )
      .onPointClick((d: any) => {
        if (onSelectEvent) onSelectEvent(d.eq);
      });

    globeRef.current
      .ringsData(pointData.filter((d) => d.magnitude >= 4.5))
      .ringLat((d: any) => d.lat)
      .ringLng((d: any) => d.lng)
      .ringColor((d: any) => () => d.ringColor)
      .ringMaxRadius((d: any) => Math.max(2, (d.magnitude - 3) * 1.8))
      .ringPropagationSpeed(1.5)
      .ringRepeatPeriod((d: any) => (d.magnitude >= 6 ? 600 : 1200));
  }, [visibleQuakes, onSelectEvent]);

  useEffect(() => {
    if (selectedEvent && globeRef.current) {
      globeRef.current.pointOfView(
        {
          lat: Number(selectedEvent.latitude),
          lng: Number(selectedEvent.longitude),
          altitude: 1.5,
        },
        1200
      );
      setAutoRotate(false);
    }
  }, [selectedEvent]);

  const handleResetView = useCallback(() => {
    if (!globeRef.current) return;
    globeRef.current.pointOfView({ lat: 20, lng: 0, altitude: 2.5 }, 1000);
    setAutoRotate(true);
  }, []);

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        borderRadius: "16px",
        overflow: "hidden",
        background: "#0a0f1a",
      }}
    >
      {/* Controls overlay */}
      <div
        style={{
          position: "absolute",
          top: "12px",
          left: "12px",
          zIndex: 10,
          display: "flex",
          flexDirection: "column",
          gap: "8px",
        }}
      >
        {/* Magnitude filter */}
        <div className="globe-control-bar">
          <span style={{ fontWeight: 600, fontSize: "11px", color: "#94a3b8" }}>Filter:</span>
          {[
            { label: `All (${earthquakes.length})`, val: 0 },
            { label: "M\u22654.0", val: 4 },
            { label: "M\u22655.0", val: 5 },
            { label: "M\u22656.0+", val: 6 },
          ].map((f) => (
            <button
              key={f.val}
              onClick={() => setMinMagFilter(f.val)}
              className={`globe-filter-btn ${minMagFilter === f.val ? "active" : ""}`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Right controls */}
      <div
        style={{
          position: "absolute",
          top: "12px",
          right: "12px",
          zIndex: 10,
          display: "flex",
          flexDirection: "column",
          gap: "8px",
          alignItems: "flex-end",
        }}
      >
        <div className="globe-control-bar">
          <Layers size={13} style={{ color: "#94a3b8" }} />
          {(["dark", "blue", "natural"] as const).map((s) => (
            <button
              key={s}
              onClick={() => setGlobeStyle(s)}
              className={`globe-filter-btn ${globeStyle === s ? "active" : ""}`}
            >
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>

        <div className="globe-control-bar">
          <button
            onClick={() => setAutoRotate(!autoRotate)}
            className={`globe-filter-btn ${autoRotate ? "active" : ""}`}
          >
            <RotateCcw size={12} /> Auto-Spin
          </button>
          <button onClick={handleResetView} className="globe-filter-btn">
            <RotateCcw size={12} /> Reset
          </button>
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="globe-filter-btn"
          >
            {isExpanded ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
            {isExpanded ? "Compact" : "Expand"}
          </button>
        </div>
      </div>

      {/* Legend */}
      <div
        style={{
          position: "absolute",
          bottom: "16px",
          right: "16px",
          zIndex: 10,
        }}
      >
        <div className="globe-control-bar" style={{ flexDirection: "column", alignItems: "flex-start", gap: "4px", padding: "10px 14px" }}>
          <div style={{ fontWeight: 700, fontSize: "11px", color: "#e2e8f0", marginBottom: "2px" }}>
            Magnitude ({visibleQuakes.length})
          </div>
          {[
            { color: "#ef4444", label: "M 6.0+ Severe" },
            { color: "#f97316", label: "M 5.0-5.9 High" },
            { color: "#eab308", label: "M 4.0-4.9 Moderate" },
            { color: "#38bdf8", label: "M < 4.0 Minor" },
          ].map((l) => (
            <div key={l.color} style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span
                style={{
                  width: "8px",
                  height: "8px",
                  borderRadius: "50%",
                  background: l.color,
                  boxShadow: `0 0 6px ${l.color}80`,
                }}
              />
              <span style={{ fontSize: "11px", color: "#cbd5e1" }}>{l.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Globe container */}
      <div
        ref={containerRef}
        style={{
          width: "100%",
          height: isExpanded ? "720px" : "560px",
          transition: "height 0.3s ease",
        }}
      />
    </div>
  );
};
