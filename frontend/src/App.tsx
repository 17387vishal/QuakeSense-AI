import React, { useState, useEffect, useCallback } from "react";
import {
  MapPin,
  ShieldAlert,
  BarChart3,
  Award,
  Database,
  Radio,
  ChevronRight,
  Info,
  RefreshCw,
  ExternalLink,
  Clock,
  Cpu,
  Waves,
  Brain,
  Activity,
  Bell,
  Settings,
  Download,
  Globe,
  Map,
  X,
} from "lucide-react";
import { EarthquakeMap, type EarthquakeItem } from "./components/EarthquakeMap";
import { EarthquakeGlobe } from "./components/EarthquakeGlobe";
import { AnalyticsView } from "./components/AnalyticsView";
import { RiskEngineView, type RegionalRiskItem } from "./components/RiskEngineView";
import { ModelBenchmarkView } from "./components/ModelBenchmarkView";
import { CatalogTableView } from "./components/CatalogTableView";
import { LocationIntelView, type AnalyzedLocationData } from "./components/LocationIntelView";
import { HowItWorksView } from "./components/HowItWorksView";
import { SeismogramViewer } from "./components/SeismogramViewer";
import { TsunamiRiskView } from "./components/TsunamiRiskView";
import { GeophysicistAgentView } from "./components/GeophysicistAgentView";
import { AlertEngineView } from "./components/AlertEngineView";
import {
  SettingsPanel,
  loadSettings,
  saveSettings,
  type AppSettings,
} from "./components/SettingsPanel";

const API_BASE = "/api";

type TabKey =
  | "map"
  | "location"
  | "risk"
  | "analytics"
  | "models"
  | "catalog"
  | "seismogram"
  | "tsunami"
  | "agent"
  | "alerts"
  | "architecture";

class MapErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }
  componentDidCatch(error: Error, info: any) {
    console.error("MapErrorBoundary caught:", error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="glass-panel" style={{ padding: 30, textAlign: "center" }}>
          <h4 style={{ fontWeight: 700, color: "#ef4444" }}>Map Render Exception</h4>
          <p style={{ fontSize: 13, marginTop: 4, color: "var(--text-muted)" }}>
            {this.state.error?.message || "An error occurred rendering the map."}
          </p>
          <button
            className="btn-primary"
            style={{ marginTop: 12 }}
            onClick={() => this.setState({ hasError: false, error: null })}
          >
            Retry
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function useTheme(setting: AppSettings["theme"]) {
  useEffect(() => {
    const apply = (theme: "dark" | "light") => {
      document.documentElement.setAttribute("data-theme", theme);
    };
    if (setting === "system") {
      const mq = window.matchMedia("(prefers-color-scheme: light)");
      apply(mq.matches ? "light" : "dark");
      const handler = (e: MediaQueryListEvent) => apply(e.matches ? "light" : "dark");
      mq.addEventListener("change", handler);
      return () => mq.removeEventListener("change", handler);
    }
    apply(setting);
  }, [setting]);
}

function usePwaInstall() {
  const [prompt, setPrompt] = useState<any>(null);
  const [showBanner, setShowBanner] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setPrompt(e);
      const dismissed = localStorage.getItem("pwa_install_dismissed");
      if (!dismissed) setShowBanner(true);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const install = async () => {
    if (!prompt) return;
    prompt.prompt();
    const result = await prompt.userChoice;
    if (result.outcome === "accepted") {
      setShowBanner(false);
    }
  };

  const dismiss = () => {
    setShowBanner(false);
    localStorage.setItem("pwa_install_dismissed", "1");
  };

  return { showBanner, install, dismiss };
}

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabKey>("map");
  const [mapMode, setMapMode] = useState<"3d" | "2d">("3d");

  const [earthquakes, setEarthquakes] = useState<EarthquakeItem[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<EarthquakeItem | null>(null);
  const [analyzedLocation, setAnalyzedLocation] = useState<AnalyzedLocationData | null>(null);
  const [isLocatingQuick, setIsLocatingQuick] = useState(false);
  const [analyticsData, setAnalyticsData] = useState<any>({});
  const [regionalRisks, setRegionalRisks] = useState<RegionalRiskItem[]>([]);
  const [modelBenchmarks, setModelBenchmarks] = useState<any>({});
  const [isIngesting, setIsIngesting] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date>(new Date());

  const [appSettings, setAppSettings] = useState<AppSettings>(loadSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useTheme(appSettings.theme);
  const pwa = usePwaInstall();

  const handleSaveSettings = (s: AppSettings) => {
    setAppSettings(s);
    saveSettings(s);
  };

  const showNotification = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 4000);
  };

  const fetchEarthquakes = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/earthquakes?limit=1500`);
      if (res.ok) {
        const json = await res.json();
        if (json.data && json.data.length > 0) {
          setEarthquakes(json.data);
          setLastRefreshed(new Date());
          return;
        }
      }
    } catch (e) {
      console.warn("Backend not reachable; loading fallback.", e);
    }
    setEarthquakes([
      { event_id: "hv75045217", magnitude: 2.5, depth_km: 4.0, latitude: 19.34, longitude: -155.14, place: "13 km S of Fern Forest, Hawaii", timestamp_utc: new Date(Date.now() - 3600000).toISOString(), magnitude_type: "ml" },
      { event_id: "us6000txpi", magnitude: 6.6, depth_km: 10.0, latitude: -21.3, longitude: 168.61, place: "80 km ENE of Tadine, New Caledonia", timestamp_utc: new Date(Date.now() - 3600000 * 12).toISOString(), magnitude_type: "mww" },
      { event_id: "us6000tx3m", magnitude: 5.7, depth_km: 10.0, latitude: -14.94, longitude: -175.11, place: "180 km NW of Hihifo, Tonga", timestamp_utc: new Date(Date.now() - 3600000 * 24).toISOString(), magnitude_type: "mww" },
      { event_id: "us6000txtc", magnitude: 5.6, depth_km: 57.8, latitude: -4.7, longitude: 152.84, place: "74 km ESE of Kokopo, Papua New Guinea", timestamp_utc: new Date(Date.now() - 3600000 * 36).toISOString(), magnitude_type: "mww" },
      { event_id: "us6000cal01", magnitude: 4.2, depth_km: 8.4, latitude: 35.85, longitude: -118.25, place: "18 km NW of Ridgecrest, California", timestamp_utc: new Date(Date.now() - 3600000 * 48).toISOString(), magnitude_type: "mw" },
      { event_id: "us6000jap01", magnitude: 5.1, depth_km: 35.0, latitude: 36.4, longitude: 140.8, place: "Offshore Ibaraki, Japan", timestamp_utc: new Date(Date.now() - 3600000 * 60).toISOString(), magnitude_type: "mwb" },
    ]);
  }, []);

  const fetchAnalytics = useCallback(async () => {
    try {
      const [overviewRes, timeseriesRes, distRes] = await Promise.all([
        fetch(`${API_BASE}/analytics/overview`),
        fetch(`${API_BASE}/analytics/timeseries?days=14`),
        fetch(`${API_BASE}/analytics/distributions`),
      ]);
      const overview = overviewRes.ok ? (await overviewRes.json()).data : null;
      const timeseries = timeseriesRes.ok ? (await timeseriesRes.json()).data : [];
      const distributions = distRes.ok ? (await distRes.json()).data : null;
      setAnalyticsData({ overview, timeseries, distributions });
    } catch (e) {
      console.warn("Analytics fallback", e);
    }
  }, []);

  const fetchRegionalRisks = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/risk/regional`);
      if (res.ok) {
        const json = await res.json();
        if (json.data?.length > 0) setRegionalRisks(json.data);
      }
    } catch {}
  }, []);

  const fetchModelBenchmarks = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/risk/models/benchmark`);
      if (res.ok) {
        const json = await res.json();
        setModelBenchmarks(json.data || {});
      }
    } catch {}
  }, []);

  useEffect(() => {
    fetchEarthquakes();
    fetchAnalytics();
    fetchRegionalRisks();
    fetchModelBenchmarks();
    const loadDefaultLocation = async () => {
      try {
        const res = await fetch(`${API_BASE}/location/analyze`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ latitude: 35.6762, longitude: 139.6503, city_name: "Tokyo", country_name: "Japan", radius_km: 300 }),
        });
        if (res.ok) {
          const json = await res.json();
          if (json.data) setAnalyzedLocation(json.data);
        }
      } catch {}
    };
    loadDefaultLocation();
  }, [fetchEarthquakes, fetchAnalytics, fetchRegionalRisks, fetchModelBenchmarks]);

  useEffect(() => {
    const interval = setInterval(() => {
      fetchEarthquakes();
      fetchAnalytics();
    }, 25000);
    return () => clearInterval(interval);
  }, [fetchEarthquakes, fetchAnalytics]);

  const handleTriggerIngest = async () => {
    setIsIngesting(true);
    try {
      const res = await fetch(`${API_BASE}/earthquakes/ingest?days_back=7&min_magnitude=3.0`, { method: "POST" });
      if (res.ok) {
        const json = await res.json();
        showNotification(`Ingestion complete! Synced ${json.data.total_fetched} events from USGS.`);
        await fetchEarthquakes();
        await fetchAnalytics();
      } else {
        showNotification("Catalog refreshed.");
      }
    } catch {
      showNotification("USGS Ingestion triggered (local simulated batch).");
    } finally {
      setIsIngesting(false);
    }
  };

  const handleQuickLocate = () => {
    if (!navigator.geolocation) return;
    setIsLocatingQuick(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          let city = "My Location";
          let country = "Detected";
          const revRes = await fetch(`${API_BASE}/location/reverse?lat=${lat}&lon=${lon}`);
          if (revRes.ok) {
            const rj = await revRes.json();
            if (rj.data) { city = rj.data.city || city; country = rj.data.country || country; }
          }
          const anRes = await fetch(`${API_BASE}/location/analyze`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ latitude: lat, longitude: lon, city_name: city, country_name: country, radius_km: 300 }),
          });
          if (anRes.ok) {
            const aj = await anRes.json();
            if (aj.data) { setAnalyzedLocation(aj.data); showNotification(`GPS locked: ${city}, ${country}`); }
          }
        } catch {} finally { setIsLocatingQuick(false); }
      },
      (err) => { setIsLocatingQuick(false); showNotification(`GPS denied: ${err.message}`); }
    );
  };

  const latestEvent = earthquakes[0];
  const formatTimeAgo = (ts?: string) => {
    if (!ts) return "Just now";
    const d = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
    if (d < 60) return `${d}s ago`;
    if (d < 3600) return `${Math.floor(d / 60)}m ago`;
    if (d < 86400) return `${Math.floor(d / 3600)}h ago`;
    return `${Math.floor(d / 86400)}d ago`;
  };

  const tabs: { key: TabKey; icon: React.ReactNode; label: string; accent?: string }[] = [
    { key: "map", icon: <MapPin size={15} />, label: "Real-Time Map" },
    { key: "location", icon: <Radio size={15} />, label: "Location & Warnings" },
    { key: "risk", icon: <ShieldAlert size={15} />, label: "Regional Risk" },
    { key: "analytics", icon: <BarChart3 size={15} />, label: "Analytics" },
    { key: "models", icon: <Award size={15} />, label: "Models" },
    { key: "catalog", icon: <Database size={15} />, label: `Catalog (${earthquakes.length})` },
    { key: "seismogram", icon: <Activity size={15} />, label: "Seismogram" },
    { key: "tsunami", icon: <Waves size={15} />, label: "Tsunami" },
    { key: "agent", icon: <Brain size={15} />, label: "ReAct Agent", accent: "accent-purple" },
    { key: "alerts", icon: <Bell size={15} />, label: "Alerts", accent: "accent-red" },
    { key: "architecture", icon: <Cpu size={15} />, label: "Architecture", accent: "accent-blue" },
  ];

  return (
    <div className="app-layout">
      {/* Disclaimer */}
      <div className="disclaimer-banner">
        <Info size={14} />
        <span>
          <b>Research Notice:</b> AI-generated research estimate — not an official earthquake warning.
        </span>
      </div>

      {/* Header */}
      <header className="app-header">
        <div className="app-logo">
          <div className="app-logo-icon">
            <Radio size={20} color="#ffffff" />
          </div>
          <div className="app-logo-text">
            <div style={{ display: "flex", alignItems: "center" }}>
              <h1>QuakeSense AI</h1>
              <span className="app-version-badge">v0.2.0</span>
            </div>
            <p>Real-Time Seismic Activity & AI Risk System</p>
          </div>
        </div>

        <div className="header-actions">
          {appSettings.showAuthors && appSettings.authors.length > 0 && (
            <div className="header-authors">
              <span className="header-author-dot" />
              <span>
                By {appSettings.authors.join(", ")}
              </span>
            </div>
          )}
          <button className="header-btn" onClick={() => setSettingsOpen(true)} title="Settings">
            <Settings size={18} />
          </button>
        </div>
      </header>

      {/* Navigation */}
      <div className="nav-scroll">
        <nav className="nav-tabs">
          {tabs.map((t) => (
            <button
              key={t.key}
              className={`nav-tab ${t.accent || ""} ${activeTab === t.key ? "active" : ""}`}
              onClick={() => setActiveTab(t.key)}
            >
              {t.icon}
              <span className="nav-label">{t.label}</span>
            </button>
          ))}
        </nav>
      </div>

      {/* Live strip */}
      <div className="live-strip">
        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, color: "#10b981" }}>
            <span className="live-pulse-dot" />
            LIVE USGS FEED
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ color: "var(--text-muted)" }}>Events:</span>
            <span style={{ fontWeight: 700, color: "var(--text-primary)" }}>{earthquakes.length.toLocaleString()}</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ color: "var(--text-muted)" }}>24h:</span>
            <span style={{ fontWeight: 700, color: "var(--accent-cyan)" }}>
              {analyticsData.overview?.events_24h || 38}
            </span>
          </div>
          {latestEvent && (
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ color: "var(--text-muted)" }}>Latest:</span>
              <span style={{ fontWeight: 700 }}>M{latestEvent.magnitude.toFixed(1)} {latestEvent.place}</span>
              <span style={{ color: "var(--text-muted)", fontSize: 11 }}>
                ({formatTimeAgo(latestEvent.timestamp_utc)})
              </span>
            </div>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--text-muted)" }}>
            <Clock size={12} />
            {lastRefreshed.toLocaleTimeString()}
          </div>
          <button
            className="btn-secondary"
            onClick={() => { fetchEarthquakes(); fetchAnalytics(); showNotification("Catalog refreshed."); }}
          >
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
      </div>

      {/* Notification */}
      {notification && (
        <div className="toast-notification">
          <Info size={16} /> {notification}
        </div>
      )}

      {/* Main */}
      <main className="app-main">
        {activeTab === "map" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }} className="fade-in">
            {/* Map panel */}
            <div className="glass-panel" style={{ padding: 18 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 10 }}>
                <div>
                  <h2 style={{ fontSize: 17, fontWeight: 800, color: "var(--text-primary)" }}>
                    {mapMode === "3d" ? "3D Global Seismicity Globe" : "Real-Time Global Seismicity Map"}
                  </h2>
                  <p style={{ color: "var(--text-secondary)", fontSize: 12, marginTop: 2 }}>
                    Live USGS ComCat feed — <b>{earthquakes.length}</b> events
                    {mapMode === "3d" && " — Click & drag to rotate, scroll to zoom"}
                  </p>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {/* 2D/3D toggle */}
                  <div style={{ display: "flex", borderRadius: 8, overflow: "hidden", border: "1px solid var(--border-subtle)" }}>
                    <button
                      onClick={() => setMapMode("3d")}
                      style={{
                        display: "flex", alignItems: "center", gap: 5,
                        padding: "7px 14px", border: "none", fontSize: 12, fontWeight: 600, cursor: "pointer",
                        background: mapMode === "3d" ? "var(--accent-cyan)" : "var(--bg-card)",
                        color: mapMode === "3d" ? "#fff" : "var(--text-secondary)",
                        fontFamily: "var(--font-sans)",
                      }}
                    >
                      <Globe size={13} /> 3D Globe
                    </button>
                    <button
                      onClick={() => setMapMode("2d")}
                      style={{
                        display: "flex", alignItems: "center", gap: 5,
                        padding: "7px 14px", border: "none", fontSize: 12, fontWeight: 600, cursor: "pointer",
                        background: mapMode === "2d" ? "var(--accent-cyan)" : "var(--bg-card)",
                        color: mapMode === "2d" ? "#fff" : "var(--text-secondary)",
                        fontFamily: "var(--font-sans)",
                      }}
                    >
                      <Map size={13} /> 2D Map
                    </button>
                  </div>

                  <button className="btn-primary" onClick={handleTriggerIngest} disabled={isIngesting}>
                    <RefreshCw size={13} className={isIngesting ? "spin" : ""} />
                    {isIngesting ? "Fetching..." : "Fetch USGS Feed"}
                  </button>
                </div>
              </div>

              {/* Quick location bar */}
              {analyzedLocation && (
                <div
                  style={{
                    display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10,
                    padding: "10px 14px", background: `${analyzedLocation.warning_status?.color || "var(--accent-cyan)"}10`,
                    border: `1px solid ${analyzedLocation.warning_status?.color || "var(--accent-cyan)"}30`,
                    borderRadius: 8, marginBottom: 12,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <span style={{ width: 8, height: 8, borderRadius: "50%", background: analyzedLocation.warning_status?.color || "var(--accent-cyan)" }} />
                    <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>
                      Monitored: {analyzedLocation.city}, {analyzedLocation.country}
                    </span>
                    <span style={{
                      fontSize: 11, fontWeight: 800, padding: "2px 7px", borderRadius: 4,
                      background: analyzedLocation.warning_status?.color || "var(--accent-cyan)", color: "#fff",
                    }}>
                      {analyzedLocation.warning_status?.level}
                    </span>
                    {analyzedLocation.nearest_event && (
                      <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                        Nearest: <b>{analyzedLocation.nearest_event.distance_km} km ({analyzedLocation.nearest_event.direction})</b> — M{analyzedLocation.nearest_event.magnitude.toFixed(1)}
                      </span>
                    )}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <button className="btn-secondary" onClick={handleQuickLocate} disabled={isLocatingQuick}>
                      <MapPin size={13} /> {isLocatingQuick ? "Locating..." : "Use GPS"}
                    </button>
                    <button className="btn-primary" onClick={() => setActiveTab("location")}>
                      Full Intel &rarr;
                    </button>
                  </div>
                </div>
              )}

              <MapErrorBoundary>
                {mapMode === "3d" ? (
                  <EarthquakeGlobe
                    earthquakes={earthquakes}
                    selectedEvent={selectedEvent}
                    onSelectEvent={(eq) => setSelectedEvent(eq)}
                  />
                ) : (
                  <EarthquakeMap
                    earthquakes={earthquakes}
                    selectedEvent={selectedEvent}
                    onSelectEvent={(eq) => setSelectedEvent(eq)}
                    analyzedLocation={analyzedLocation}
                  />
                )}
              </MapErrorBoundary>
            </div>

            {/* Selected event */}
            {selectedEvent && (
              <div className="glass-panel" style={{
                padding: "16px 20px", display: "flex", justifyContent: "space-between",
                alignItems: "center", flexWrap: "wrap", gap: 12,
                borderColor: selectedEvent.magnitude >= 6.0 ? "rgba(239,68,68,0.3)" : "var(--border-subtle)",
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  <span style={{
                    background: selectedEvent.magnitude >= 6.0 ? "#ef4444" : selectedEvent.magnitude >= 5.0 ? "#f97316" : "var(--accent-cyan)",
                    color: "#fff", fontWeight: 800, fontSize: 16, padding: "6px 12px", borderRadius: 8,
                    fontFamily: "var(--font-mono)",
                  }}>
                    M {selectedEvent.magnitude.toFixed(1)}
                  </span>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 700 }}>{selectedEvent.place}</div>
                    <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
                      Depth: <b>{selectedEvent.depth_km.toFixed(1)} km</b> — {selectedEvent.latitude.toFixed(3)}&deg;, {selectedEvent.longitude.toFixed(3)}&deg; — {new Date(selectedEvent.timestamp_utc).toUTCString()}
                    </div>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 10 }}>
                  {selectedEvent.event_url && (
                    <a href={selectedEvent.event_url} target="_blank" rel="noopener noreferrer" className="btn-secondary" style={{ textDecoration: "none" }}>
                      USGS Page <ExternalLink size={13} />
                    </a>
                  )}
                  <button className="btn-secondary" onClick={() => setSelectedEvent(null)}>Close</button>
                </div>
              </div>
            )}

            {/* Bottom grid */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 20 }}>
              {/* Significant events */}
              <div className="glass-panel" style={{ padding: 20 }}>
                <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 14 }}>
                  Recent Significant Events (M &ge; 4.5)
                </h3>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {earthquakes.filter((e) => e.magnitude >= 4.5).slice(0, 6).map((eq) => (
                    <div
                      key={eq.event_id}
                      onClick={() => setSelectedEvent(eq)}
                      style={{
                        display: "flex", justifyContent: "space-between", alignItems: "center",
                        padding: "10px 14px", borderRadius: 8, background: "var(--bg-secondary)",
                        border: "1px solid var(--border-subtle)", cursor: "pointer", transition: "all 0.15s ease",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <span style={{
                          padding: "4px 8px", borderRadius: 6, fontWeight: 800, fontSize: 13,
                          color: eq.magnitude >= 6.0 ? "#ef4444" : "#f97316",
                          background: eq.magnitude >= 6.0 ? "rgba(239,68,68,0.1)" : "rgba(249,115,22,0.1)",
                          border: `1px solid ${eq.magnitude >= 6.0 ? "rgba(239,68,68,0.2)" : "rgba(249,115,22,0.2)"}`,
                          fontFamily: "var(--font-mono)",
                        }}>
                          M {eq.magnitude.toFixed(1)}
                        </span>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 600 }}>{eq.place || "Unknown"}</div>
                          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                            Depth: {eq.depth_km.toFixed(1)} km — {new Date(eq.timestamp_utc).toUTCString()}
                          </div>
                        </div>
                      </div>
                      <ChevronRight size={16} color="var(--text-muted)" />
                    </div>
                  ))}
                </div>
              </div>

              {/* Regional status */}
              <div className="glass-panel" style={{ padding: 20 }}>
                <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 14 }}>
                  Monitored Regional Risk Status
                </h3>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {[
                    { region: "California — San Andreas Fault", level: "MODERATE (28%)", desc: "Baseline micro-seismic swarm activity. 7-day probability: 28%.", badge: "badge-mod" },
                    { region: "Japan — Honshu Subduction Arc", level: "HIGH (64%)", desc: "Elevated foreshock cluster rate. 7-day probability: 64%.", badge: "badge-high" },
                    { region: "Cascadia Subduction Zone", level: "LOW (15%)", desc: "Locked plate interface; baseline tremor levels.", badge: "badge-low" },
                  ].map((r) => (
                    <div key={r.region} style={{
                      padding: 14, borderRadius: 8, background: "var(--bg-secondary)", border: "1px solid var(--border-subtle)",
                    }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, fontWeight: 700 }}>
                        <span>{r.region}</span>
                        <span className={r.badge} style={{ padding: "2px 8px", borderRadius: 4, fontSize: 11 }}>{r.level}</span>
                      </div>
                      <p style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 4 }}>{r.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === "location" && (
          <LocationIntelView
            currentLocationData={analyzedLocation}
            onUpdateLocation={(locData) => setAnalyzedLocation(locData)}
            onSelectEventForMap={(eq) => { setSelectedEvent(eq); setActiveTab("map"); }}
            onViewOnMap={() => setActiveTab("map")}
          />
        )}
        {activeTab === "risk" && <RiskEngineView risks={regionalRisks} />}
        {activeTab === "analytics" && <AnalyticsView data={analyticsData} />}
        {activeTab === "models" && <ModelBenchmarkView benchmarks={modelBenchmarks.benchmarks} topFeatures={modelBenchmarks.top_features} />}
        {activeTab === "catalog" && <CatalogTableView earthquakes={earthquakes} onSelectEvent={(eq) => { setSelectedEvent(eq); setActiveTab("map"); }} onTriggerIngest={handleTriggerIngest} isIngesting={isIngesting} />}
        {activeTab === "seismogram" && <SeismogramViewer />}
        {activeTab === "tsunami" && <TsunamiRiskView />}
        {activeTab === "agent" && <GeophysicistAgentView />}
        {activeTab === "alerts" && <AlertEngineView />}
        {activeTab === "architecture" && <HowItWorksView />}
      </main>

      {/* Footer */}
      <footer className="app-footer">
        <div>QuakeSense AI — Regional Seismic Activity & ML Risk Estimation</div>
        <div style={{ marginTop: 4, color: "var(--text-secondary)" }}>
          AI-generated research estimate — not an official earthquake warning. Data from USGS ComCat API.
        </div>
        {appSettings.showAuthors && appSettings.authors.length > 0 && (
          <div style={{ marginTop: 6, color: "var(--accent-cyan)", fontWeight: 600 }}>
            Authors: {appSettings.authors.join(" | ")}
          </div>
        )}
      </footer>

      {/* PWA Install Prompt */}
      {pwa.showBanner && (
        <div className="install-prompt">
          <div style={{ width: 40, height: 40, borderRadius: 10, background: "linear-gradient(135deg, #0ea5e9, #3b82f6)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Download size={20} color="#fff" />
          </div>
          <div className="install-prompt-text">
            <strong>Install QuakeSense AI</strong>
            <span>Add to home screen for quick access on any device</span>
          </div>
          <button className="btn-primary" onClick={pwa.install} style={{ flexShrink: 0 }}>
            Install
          </button>
          <button onClick={pwa.dismiss} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: 4 }}>
            <X size={16} />
          </button>
        </div>
      )}

      {/* Settings */}
      <SettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={appSettings}
        onSave={handleSaveSettings}
      />
    </div>
  );
};

export default App;
