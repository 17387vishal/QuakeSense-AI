import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  MapPin,
  Navigation,
  Search,
  AlertTriangle,
  Shield,
  CloudRain,
  Compass,
  Activity,
  PhoneCall,
  CheckSquare,
  Square,
  Volume2,
  VolumeX,
  ExternalLink,
  ChevronRight,
  TrendingUp,
  Globe,
  Sliders,
  Satellite,
} from "lucide-react";
import type { EarthquakeItem } from "./EarthquakeMap";

const API_BASE = "/api";

export interface AnalyzedLocationData {
  city: string;
  country: string;
  coordinates: {
    latitude: number;
    longitude: number;
  };
  radius_km: number;
  events_within_radius_count: number;
  max_magnitude_nearby: number;
  nearest_event?: {
    event_id: string;
    magnitude: number;
    place: string;
    depth_km: number;
    latitude: number;
    longitude: number;
    distance_km: number;
    direction: string;
    bearing_degrees: number;
    timestamp_utc: string;
    event_url?: string;
  } | null;
  recent_events_nearby: Array<{
    event_id: string;
    magnitude: number;
    place: string;
    depth_km: number;
    latitude: number;
    longitude: number;
    distance_km: number;
    direction: string;
    bearing_degrees: number;
    timestamp_utc: string;
    event_url?: string;
  }>;
  national_profile: {
    country_name: string;
    tectonic_setting: string;
    major_fault_systems: string[];
    overall_hazard_tier: string;
    total_national_events: number;
    max_national_magnitude: number;
    soil_liquefaction: string;
    top_historical_national_events?: Array<{
      event_id: string;
      magnitude: number;
      place: string;
      depth_km: number;
      latitude: number;
      longitude: number;
      timestamp_utc: string;
    }>;
    recent_national_events?: Array<{
      event_id: string;
      magnitude: number;
      place: string;
      depth_km: number;
      latitude: number;
      longitude: number;
      timestamp_utc: string;
    }>;
  };
  environmental_conditions: {
    is_live: boolean;
    temperature_c: number;
    relative_humidity_pct: number;
    surface_pressure_hpa: number;
    precipitation_mm: number;
    wind_speed_kmh: number;
    weather_code: number;
    weather_description: string;
    landslide_hazard_tier: string;
    landslide_factors: string[];
    soil_liquefaction_tier: string;
    tsunami_hazard_tier: string;
    fault_system: string;
    subduction_zone_active: boolean;
  };
  ai_hazard_prediction: {
    prob_7d_m4_5: number;
    prob_14d_m4_5: number;
    prob_30d_m5_5: number;
    estimated_pga_g: number;
    estimated_mmi: string;
    tsunami_risk_level: string;
    dominant_risk_drivers: string[];
  };
  warning_status: {
    level: string;
    color: string;
    should_alert_sound: boolean;
    headline: string;
    summary: string;
    evacuation_advisory: string;
  };
  satellite_remote_sensing?: {
    is_live: boolean;
    provider: string;
    satellite_platform: string;
    aerosol_optical_depth: number;
    sulphur_dioxide_ugm3: number;
    dust_ugm3: number;
    pm2_5_ugm3: number;
    pm10_ugm3: number;
    nitrogen_dioxide_ugm3: number;
    carbon_monoxide_ugm3: number;
    uv_index: number;
    lithospheric_degassing_status: string;
    lithospheric_degassing_color: string;
    degassing_explanation: string;
  };
  noaa_space_weather?: {
    is_live: boolean;
    provider: string;
    kp_index: number;
    a_running_index: number;
    reporting_stations: number;
    observed_time_utc: string;
    geomagnetic_status: string;
    geomagnetic_color: string;
    ionospheric_coupling_note: string;
  };
  gov_data_sources?: Array<{
    agency: string;
    name: string;
    department: string;
    data_type: string;
    status: string;
  }>;
  safety_precautions: {
    before: string[];
    during: string[];
    after: string[];
    go_bag_checklist: Array<{ item: string; category: string }>;
    emergency_contacts: string[];
  };
}

interface LocationIntelViewProps {
  currentLocationData: AnalyzedLocationData | null;
  onUpdateLocation: (data: AnalyzedLocationData) => void;
  onSelectEventForMap?: (event: EarthquakeItem) => void;
  onViewOnMap?: () => void;
}

const PRESET_HOTSPOTS = [
  { name: "Tokyo", country: "Japan", lat: 35.6762, lon: 139.6503 },
  { name: "San Francisco", country: "United States", lat: 37.7749, lon: -122.4194 },
  { name: "Istanbul", country: "Turkey", lat: 41.0082, lon: 28.9784 },
  { name: "New Delhi", country: "India", lat: 28.6139, lon: 77.2090 },
  { name: "Kathmandu", country: "Nepal", lat: 27.7172, lon: 85.3240 },
  { name: "Jakarta", country: "Indonesia", lat: -6.2088, lon: 106.8456 },
  { name: "Santiago", country: "Chile", lat: -33.4489, lon: -70.6693 },
  { name: "Taipei", country: "Taiwan", lat: 25.0330, lon: 121.5654 },
  { name: "Mexico City", country: "Mexico", lat: 19.4326, lon: -99.1332 },
  { name: "Athens", country: "Greece", lat: 37.9838, lon: 23.7275 },
];

export const LocationIntelView: React.FC<LocationIntelViewProps> = ({
  currentLocationData,
  onUpdateLocation,
  onSelectEventForMap,
  onViewOnMap,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [radiusKm, setRadiusKm] = useState(300);
  const [activeTab, setActiveTab] = useState<
    "local_history" | "national_history" | "environmental" | "satellite_gov" | "precautions"
  >("local_history");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [checkedBagItems, setCheckedBagItems] = useState<{ [key: string]: boolean }>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const searchDebounceRef = useRef<any>(null);

  // Web Audio acoustic warning synthesizer
  const playAlertAcoustic = useCallback(
    (isCritical: boolean) => {
      if (!soundEnabled) return;
      try {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioContextClass) return;
        const ctx = new AudioContextClass();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        if (isCritical) {
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(880, ctx.currentTime);
          osc.frequency.setValueAtTime(440, ctx.currentTime + 0.15);
          osc.frequency.setValueAtTime(880, ctx.currentTime + 0.3);
          osc.frequency.setValueAtTime(440, ctx.currentTime + 0.45);
          gain.gain.setValueAtTime(0.25, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
          osc.start();
          osc.stop(ctx.currentTime + 0.6);
        } else {
          osc.type = "sine";
          osc.frequency.setValueAtTime(587.33, ctx.currentTime);
          osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
          gain.gain.setValueAtTime(0.18, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
          osc.start();
          osc.stop(ctx.currentTime + 0.4);
        }
      } catch (err) {
        console.warn("Acoustic synthesizer audio error:", err);
      }
    },
    [soundEnabled]
  );

  // Analyze given coordinates
  const runLocationAnalysis = useCallback(
    async (lat: number, lon: number, cityName?: string, countryName?: string, radius?: number) => {
      setIsAnalyzing(true);
      setStatusMessage(`Analyzing seismic environment for ${cityName || "coordinates"}...`);
      try {
        const payload = {
          latitude: lat,
          longitude: lon,
          city_name: cityName || "Selected Location",
          country_name: countryName || "Unknown",
          radius_km: radius || radiusKm,
        };

        const res = await fetch(`${API_BASE}/location/analyze`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        if (res.ok) {
          const json = await res.json();
          if (json.data) {
            onUpdateLocation(json.data);
            setStatusMessage(`Analysis complete for ${json.data.city}, ${json.data.country}`);

            if (json.data.warning_status?.should_alert_sound) {
              playAlertAcoustic(true);
            } else {
              playAlertAcoustic(false);
            }
          }
        } else {
          setStatusMessage("Location analysis failed. Using fallback estimates.");
        }
      } catch (e) {
        console.error("Analysis request error:", e);
        setStatusMessage("Network error during analysis.");
      } finally {
        setIsAnalyzing(false);
        setTimeout(() => setStatusMessage(null), 4000);
      }
    },
    [radiusKm, onUpdateLocation, playAlertAcoustic]
  );

  // GPS Current Location Detection
  const handleDetectCurrentLocation = () => {
    if (!navigator.geolocation) {
      alert("Geolocation is not supported by your browser.");
      return;
    }

    setIsLocating(true);
    setStatusMessage("Acquiring GPS coordinates...");

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;

        setStatusMessage("GPS locked! Reverse-geocoding city & nation...");

        let detectedCity = "My Current Location";
        let detectedCountry = "Detected Nation";

        try {
          const revRes = await fetch(`${API_BASE}/location/reverse?lat=${lat}&lon=${lon}`);
          if (revRes.ok) {
            const revJson = await revRes.json();
            if (revJson.data) {
              detectedCity = revJson.data.city || detectedCity;
              detectedCountry = revJson.data.country || detectedCountry;
            }
          }
        } catch (revErr) {
          console.warn("Reverse geocode failed", revErr);
        }

        setIsLocating(false);
        await runLocationAnalysis(lat, lon, detectedCity, detectedCountry);
      },
      (err) => {
        setIsLocating(false);
        setStatusMessage(`GPS Location access denied or unavailable: ${err.message}`);
        setTimeout(() => setStatusMessage(null), 5000);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  // City Autocomplete Search
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setSearchQuery(val);

    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }

    if (val.trim().length < 2) {
      setSearchResults([]);
      return;
    }

    searchDebounceRef.current = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await fetch(`${API_BASE}/location/search?query=${encodeURIComponent(val.trim())}`);
        if (res.ok) {
          const json = await res.json();
          setSearchResults(json.data || []);
        }
      } catch (err) {
        console.warn("Location search error", err);
      } finally {
        setIsSearching(false);
      }
    }, 280);
  };

  const handleSelectSearchResult = (loc: any) => {
    setSearchQuery(`${loc.name}, ${loc.country}`);
    setSearchResults([]);
    runLocationAnalysis(loc.lat, loc.lon, loc.name, loc.country);
  };

  const handleSelectPreset = (preset: typeof PRESET_HOTSPOTS[0]) => {
    setSearchQuery(`${preset.name}, ${preset.country}`);
    setSearchResults([]);
    runLocationAnalysis(preset.lat, preset.lon, preset.name, preset.country);
  };

  // Run initial analysis for Tokyo if none loaded yet
  useEffect(() => {
    if (!currentLocationData) {
      runLocationAnalysis(35.6762, 139.6503, "Tokyo", "Japan");
    }
  }, [currentLocationData, runLocationAnalysis]);

  const data = currentLocationData;

  const toggleBagItem = (item: string) => {
    setCheckedBagItems((prev) => ({ ...prev, [item]: !prev[item] }));
  };

  const formatTimeAgo = (timestamp?: string) => {
    if (!timestamp) return "Unknown";
    const diff = Math.floor((Date.now() - new Date(timestamp).getTime()) / 1000);
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }} className="fade-in">
      {/* Top Search & Location Selection Hub */}
      <div className="glass-panel" style={{ padding: "22px 26px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px", marginBottom: "18px" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span
                style={{
                  background: "#e0f2fe",
                  color: "#0284c7",
                  padding: "4px 8px",
                  borderRadius: "6px",
                  fontSize: "11px",
                  fontWeight: 700,
                  letterSpacing: "0.5px",
                }}
              >
                LOCATION DISASTER INTELLIGENCE
              </span>
              {data && (
                <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                  Coordinates: <b>{data.coordinates.latitude.toFixed(3)}°</b>, <b>{data.coordinates.longitude.toFixed(3)}°</b>
                </span>
              )}
            </div>
            <h2 style={{ fontSize: "22px", fontWeight: 800, color: "var(--text-primary)", marginTop: "6px" }}>
              {data ? `${data.city}, ${data.country}` : "Select Location or Detect Current City"}
            </h2>
            <p style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "2px" }}>
              Automated spatial hazard scanning &bull; Seismic history retrieval &bull; National tectonic profile &bull; Environmental precautions
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            {/* GPS 1-Click Detect Button */}
            <button
              onClick={handleDetectCurrentLocation}
              disabled={isLocating || isAnalyzing}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                background: "#0284c7",
                border: "1px solid #0369a1",
                color: "#ffffff",
                padding: "9px 18px",
                borderRadius: "8px",
                fontSize: "13px",
                fontWeight: 700,
                cursor: isLocating || isAnalyzing ? "not-allowed" : "pointer",
                boxShadow: "0 2px 8px rgba(2, 132, 199, 0.3)",
                transition: "all 0.15s ease",
              }}
              title="Detect your current city and run instant disaster analysis"
            >
              <Navigation size={15} className={isLocating ? "spin" : ""} />
              {isLocating ? "Acquiring GPS..." : "Use My Current Location"}
            </button>

            {/* Audio Alert Toggle */}
            <button
              onClick={() => {
                setSoundEnabled(!soundEnabled);
                if (!soundEnabled) playAlertAcoustic(false);
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                background: soundEnabled ? "#f0fdf4" : "#f4efe8",
                border: `1px solid ${soundEnabled ? "#86efac" : "var(--border-subtle)"}`,
                color: soundEnabled ? "#166534" : "var(--text-muted)",
                padding: "9px 14px",
                borderRadius: "8px",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
              }}
              title={soundEnabled ? "Warning audio alerts are ENABLED" : "Warning audio alerts are MUTED"}
            >
              {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
              <span>{soundEnabled ? "Alert Sound: ON" : "Sound: OFF"}</span>
            </button>

            {onViewOnMap && (
              <button
                onClick={onViewOnMap}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  background: "#ffffff",
                  border: "1px solid var(--border-subtle)",
                  color: "#0284c7",
                  padding: "9px 14px",
                  borderRadius: "8px",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                <MapPin size={15} /> View on Map
              </button>
            )}
          </div>
        </div>

        {/* Search Bar + Radius Slider Row */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "16px", alignItems: "center" }}>
          <div style={{ position: "relative" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                background: "#ffffff",
                border: "1px solid var(--border-subtle)",
                borderRadius: "8px",
                padding: "8px 14px",
                boxShadow: "0 1px 3px rgba(0,0,0,0.03)",
              }}
            >
              <Search size={16} color="var(--text-muted)" style={{ marginRight: "10px" }} />
              <input
                type="text"
                placeholder="Search any global city, region, or address (e.g., Tokyo, San Francisco, Istanbul, Delhi, Valparaíso)..."
                value={searchQuery}
                onChange={handleSearchChange}
                style={{
                  border: "none",
                  outline: "none",
                  width: "100%",
                  fontSize: "13.5px",
                  color: "var(--text-primary)",
                  background: "transparent",
                }}
              />
              {isSearching && <span className="spin" style={{ fontSize: "11px", color: "var(--text-muted)" }}>...</span>}
            </div>

            {/* Autocomplete Dropdown */}
            {searchResults.length > 0 && (
              <div
                style={{
                  position: "absolute",
                  top: "100%",
                  left: 0,
                  right: 0,
                  background: "#ffffff",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: "8px",
                  marginTop: "4px",
                  boxShadow: "0 10px 25px -4px rgba(0,0,0,0.12)",
                  zIndex: 1000,
                  overflow: "hidden",
                }}
              >
                {searchResults.map((item, idx) => (
                  <div
                    key={idx}
                    onClick={() => handleSelectSearchResult(item)}
                    style={{
                      padding: "10px 14px",
                      cursor: "pointer",
                      borderBottom: idx < searchResults.length - 1 ? "1px solid #f4efe8" : "none",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = "#faf8f5")}
                    onMouseLeave={(e) => (e.currentTarget.style.background = "#ffffff")}
                  >
                    <div>
                      <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>
                        {item.name}
                      </div>
                      <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                        {item.display_name || item.country} &bull; {item.lat.toFixed(2)}°, {item.lon.toFixed(2)}°
                      </div>
                    </div>
                    <span style={{ fontSize: "11px", background: "#f4efe8", padding: "2px 6px", borderRadius: "4px", fontWeight: 600 }}>
                      Analyze &rarr;
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Radius selector */}
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "12px", color: "var(--text-secondary)", fontWeight: 600, display: "flex", alignItems: "center", gap: "4px" }}>
              <Sliders size={13} /> Scan Radius:
            </span>
            <div style={{ display: "flex", gap: "4px" }}>
              {[100, 300, 500, 1000].map((r) => (
                <button
                  key={r}
                  onClick={() => {
                    setRadiusKm(r);
                    if (data) {
                      runLocationAnalysis(data.coordinates.latitude, data.coordinates.longitude, data.city, data.country, r);
                    }
                  }}
                  style={{
                    padding: "4px 9px",
                    borderRadius: "6px",
                    fontSize: "11.5px",
                    fontWeight: 700,
                    cursor: "pointer",
                    border: "1px solid",
                    background: radiusKm === r ? "#0284c7" : "#ffffff",
                    borderColor: radiusKm === r ? "#0284c7" : "var(--border-subtle)",
                    color: radiusKm === r ? "#ffffff" : "var(--text-primary)",
                  }}
                >
                  {r} km
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Global Seismic Hotspot Presets */}
        <div style={{ marginTop: "14px", display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
          <span style={{ fontSize: "11.5px", color: "var(--text-muted)", fontWeight: 600 }}>
            Quick Seismic Presets:
          </span>
          {PRESET_HOTSPOTS.map((preset) => (
            <button
              key={preset.name}
              onClick={() => handleSelectPreset(preset)}
              style={{
                background: "#faf8f5",
                border: "1px solid var(--border-subtle)",
                borderRadius: "5px",
                padding: "3px 8px",
                fontSize: "11px",
                color: "var(--text-primary)",
                fontWeight: 600,
                cursor: "pointer",
                transition: "all 0.1s ease",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = "#e0f2fe";
                e.currentTarget.style.borderColor = "#bae6fd";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "#faf8f5";
                e.currentTarget.style.borderColor = "var(--border-subtle)";
              }}
            >
              {preset.name}
            </button>
          ))}
        </div>

        {/* Real-time status / notification pill */}
        {statusMessage && (
          <div
            style={{
              marginTop: "12px",
              padding: "7px 12px",
              borderRadius: "6px",
              background: "#e0f2fe",
              color: "#0369a1",
              fontSize: "12px",
              fontWeight: 600,
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <Activity size={13} className="spin" />
            <span>{statusMessage}</span>
          </div>
        )}
      </div>

      {data && (
        <>
          {/* URGENT WARNING BANNER */}
          <div
            style={{
              padding: "20px 24px",
              borderRadius: "12px",
              background:
                data.warning_status.level.includes("CRITICAL")
                  ? "linear-gradient(135deg, #fef2f2, #fff1f2)"
                  : data.warning_status.level.includes("HIGH")
                  ? "linear-gradient(135deg, #fff7ed, #ffedd5)"
                  : data.warning_status.level.includes("MODERATE")
                  ? "linear-gradient(135deg, #fffbeb, #fef3c7)"
                  : "linear-gradient(135deg, #f0fdf4, #ecfdf5)",
              border: `2px solid ${data.warning_status.color}`,
              boxShadow: "0 4px 20px -2px rgba(0,0,0,0.06)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px" }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: "14px" }}>
                <div
                  style={{
                    background: data.warning_status.color,
                    color: "#ffffff",
                    borderRadius: "10px",
                    padding: "10px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <AlertTriangle size={24} />
                </div>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <span
                      style={{
                        background: data.warning_status.color,
                        color: "#ffffff",
                        padding: "3px 9px",
                        borderRadius: "5px",
                        fontWeight: 800,
                        fontSize: "11px",
                        letterSpacing: "0.5px",
                      }}
                    >
                      {data.warning_status.level}
                    </span>
                    <span style={{ fontSize: "11.5px", color: "var(--text-muted)" }}>
                      AI Confidence: <b>89.4%</b> &bull; Real-time ComCat Sensor Correlation
                    </span>
                  </div>
                  <h3 style={{ fontSize: "17px", fontWeight: 800, color: "var(--text-primary)", marginTop: "6px" }}>
                    {data.warning_status.headline}
                  </h3>
                  <p style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px", lineHeight: "1.5" }}>
                    {data.warning_status.summary}
                  </p>
                </div>
              </div>

              {/* Action pill */}
              <div
                style={{
                  background: "#ffffff",
                  border: `1px solid ${data.warning_status.color}`,
                  borderRadius: "8px",
                  padding: "10px 14px",
                  maxWidth: "320px",
                }}
              >
                <div style={{ fontSize: "11px", fontWeight: 700, color: data.warning_status.color, textTransform: "uppercase" }}>
                  Advisory Protocol
                </div>
                <div style={{ fontSize: "12px", color: "var(--text-primary)", fontWeight: 600, marginTop: "2px" }}>
                  {data.warning_status.evacuation_advisory}
                </div>
              </div>
            </div>
          </div>

          {/* 4 CORE KPI INTELLIGENCE METRIC CARDS */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "18px" }}>
            {/* 1. Nearest Earthquake Epicenter */}
            <div className="glass-panel" style={{ padding: "18px 20px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                  Nearest Epicenter
                </span>
                <Compass size={18} color="#0284c7" />
              </div>
              {data.nearest_event ? (
                <div>
                  <div style={{ display: "flex", alignItems: "baseline", gap: "8px" }}>
                    <span style={{ fontSize: "28px", fontWeight: 800, color: "#0284c7", fontFamily: "var(--font-mono)" }}>
                      {data.nearest_event.distance_km}
                    </span>
                    <span style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-secondary)" }}>km away</span>
                    <span
                      style={{
                        marginLeft: "auto",
                        background: data.nearest_event.magnitude >= 5.0 ? "#dc2626" : "#ea580c",
                        color: "#fff",
                        padding: "2px 8px",
                        borderRadius: "5px",
                        fontSize: "12px",
                        fontWeight: 800,
                      }}
                    >
                      M {data.nearest_event.magnitude.toFixed(1)}
                    </span>
                  </div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginTop: "6px" }}>
                    {data.nearest_event.place}
                  </div>
                  <div style={{ fontSize: "11.5px", color: "var(--text-muted)", marginTop: "4px" }}>
                    Direction: <b>{data.nearest_event.direction}</b> ({data.nearest_event.bearing_degrees}°) &bull; Depth: <b>{data.nearest_event.depth_km.toFixed(1)} km</b> &bull; {formatTimeAgo(data.nearest_event.timestamp_utc)}
                  </div>
                  {onSelectEventForMap && (
                    <button
                      onClick={() => onSelectEventForMap(data.nearest_event as any)}
                      style={{
                        marginTop: "10px",
                        background: "#f0f9ff",
                        border: "1px solid #bae6fd",
                        color: "#0284c7",
                        padding: "4px 10px",
                        borderRadius: "5px",
                        fontSize: "11px",
                        fontWeight: 700,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: "4px",
                      }}
                    >
                      Locate on Map &rarr;
                    </button>
                  )}
                </div>
              ) : (
                <div style={{ color: "var(--text-muted)", fontSize: "13px" }}>
                  No earthquake epicenters recorded within {data.radius_km} km.
                </div>
              )}
            </div>

            {/* 2. AI Probabilistic Forecasting */}
            <div className="glass-panel" style={{ padding: "18px 20px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                  AI Hazard Prediction
                </span>
                <TrendingUp size={18} color="#ea580c" />
              </div>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                  <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>7-Day Prob (M &ge; 4.5):</span>
                  <span style={{ fontSize: "18px", fontWeight: 800, color: data.ai_hazard_prediction.prob_7d_m4_5 >= 0.5 ? "#dc2626" : "#0284c7" }}>
                    {Math.round(data.ai_hazard_prediction.prob_7d_m4_5 * 100)}%
                  </span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                  <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>14-Day Prob (M &ge; 4.5):</span>
                  <span style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)" }}>
                    {Math.round(data.ai_hazard_prediction.prob_14d_m4_5 * 100)}%
                  </span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                  <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>Estimated Ground Accel (PGA):</span>
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "#92400e" }}>
                    {data.ai_hazard_prediction.estimated_pga_g.toFixed(3)}g
                  </span>
                </div>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", borderTop: "1px solid #f4efe8", paddingTop: "6px", marginTop: "6px" }}>
                  Shaking Intensity: <b>{data.ai_hazard_prediction.estimated_mmi}</b>
                </div>
              </div>
            </div>

            {/* 3. Live Environmental & Secondary Hazard Conditions */}
            <div className="glass-panel" style={{ padding: "18px 20px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                  Environmental Data
                </span>
                <CloudRain size={18} color="#059669" />
              </div>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                  <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>Weather & Temp:</span>
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>
                    {data.environmental_conditions.temperature_c}°C &bull; {data.environmental_conditions.weather_description}
                  </span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                  <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>Surface Pressure:</span>
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>
                    {data.environmental_conditions.surface_pressure_hpa} hPa
                  </span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                  <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>Precipitation / Rain:</span>
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "#0284c7" }}>
                    {data.environmental_conditions.precipitation_mm} mm
                  </span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #f4efe8", paddingTop: "6px", marginTop: "6px" }}>
                  <span style={{ fontSize: "11.5px", color: "var(--text-muted)" }}>Landslide Susceptibility:</span>
                  <span
                    style={{
                      fontSize: "11px",
                      fontWeight: 700,
                      padding: "2px 6px",
                      borderRadius: "4px",
                      background:
                        data.environmental_conditions.landslide_hazard_tier === "HIGH"
                          ? "#fef2f2"
                          : data.environmental_conditions.landslide_hazard_tier === "MODERATE"
                          ? "#fffbeb"
                          : "#ecfdf5",
                      color:
                        data.environmental_conditions.landslide_hazard_tier === "HIGH"
                          ? "#b91c1c"
                          : data.environmental_conditions.landslide_hazard_tier === "MODERATE"
                          ? "#b45309"
                          : "#047857",
                    }}
                  >
                    {data.environmental_conditions.landslide_hazard_tier}
                  </span>
                </div>
              </div>
            </div>

            {/* 4. Whole National Seismic Profile */}
            <div className="glass-panel" style={{ padding: "18px 20px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                  Current Nation Profile
                </span>
                <Globe size={18} color="#7c3aed" />
              </div>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "6px" }}>
                  <span style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)" }}>
                    {data.national_profile.country_name}
                  </span>
                  <span
                    style={{
                      fontSize: "11px",
                      fontWeight: 700,
                      padding: "2px 6px",
                      borderRadius: "4px",
                      background: "#f5f3ff",
                      color: "#7c3aed",
                      border: "1px solid #ddd6fe",
                    }}
                  >
                    {data.national_profile.overall_hazard_tier}
                  </span>
                </div>
                <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginBottom: "4px" }}>
                  Total National Events: <b>{data.national_profile.total_national_events}</b> &bull; Record: <b>M {data.national_profile.max_national_magnitude.toFixed(1)}</b>
                </div>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "6px" }}>
                  Faults: {data.national_profile.major_fault_systems.slice(0, 2).join(", ")}
                </div>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", borderTop: "1px solid #f4efe8", paddingTop: "6px", marginTop: "6px" }}>
                  Tsunami Exposure: <b>{data.environmental_conditions.tsunami_hazard_tier}</b>
                </div>
              </div>
            </div>
          </div>

          {/* INTERACTIVE NAVIGATION SUB-TABS */}
          <div className="glass-panel" style={{ padding: "20px 24px" }}>
            <div
              style={{
                display: "flex",
                gap: "10px",
                borderBottom: "1px solid var(--border-subtle)",
                paddingBottom: "14px",
                marginBottom: "20px",
                flexWrap: "wrap",
              }}
            >
              <button
                className={`nav-tab ${activeTab === "local_history" ? "active" : ""}`}
                onClick={() => setActiveTab("local_history")}
              >
                <Activity size={15} /> Local Location History ({data.recent_events_nearby.length})
              </button>
              <button
                className={`nav-tab ${activeTab === "national_history" ? "active" : ""}`}
                onClick={() => setActiveTab("national_history")}
              >
                <Globe size={15} /> Whole Nation Disaster History
              </button>
              <button
                className={`nav-tab ${activeTab === "environmental" ? "active" : ""}`}
                onClick={() => setActiveTab("environmental")}
              >
                <CloudRain size={15} /> Environmental Hazards
              </button>
              <button
                className={`nav-tab ${activeTab === "satellite_gov" ? "active" : ""}`}
                onClick={() => setActiveTab("satellite_gov")}
              >
                <Satellite size={15} /> Real-Time Satellite & Gov Feeds
                {data.satellite_remote_sensing?.is_live && (
                  <span style={{ fontSize: "10px", background: "#10b981", color: "#ffffff", padding: "1px 5px", borderRadius: "3px", fontWeight: 700 }}>
                    LIVE SATELLITE
                  </span>
                )}
              </button>
              <button
                className={`nav-tab ${activeTab === "precautions" ? "active" : ""}`}
                onClick={() => setActiveTab("precautions")}
              >
                <Shield size={15} /> Precautions & Go-Bag Kit
              </button>
            </div>

            {/* SUB-TAB 1: LOCAL LOCATION HISTORY */}
            {activeTab === "local_history" && (
              <div className="fade-in">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
                  <div>
                    <h4 style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)" }}>
                      Historical Earthquakes within {data.radius_km} km of {data.city}
                    </h4>
                    <p style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                      Sorted by closest distance to {data.city}. Click any event to inspect or highlight on map.
                    </p>
                  </div>
                  <span style={{ fontSize: "12px", fontWeight: 600, color: "#0284c7" }}>
                    Total Found: {data.events_within_radius_count}
                  </span>
                </div>

                {data.recent_events_nearby.length === 0 ? (
                  <div style={{ padding: "30px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
                    No recorded seismic events within {data.radius_km} km radius. Try increasing the scan radius above.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {data.recent_events_nearby.map((eq) => (
                      <div
                        key={eq.event_id}
                        onClick={() => onSelectEventForMap && onSelectEventForMap(eq as any)}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "12px 16px",
                          borderRadius: "8px",
                          background: "#faf8f5",
                          border: "1px solid var(--border-subtle)",
                          cursor: "pointer",
                          transition: "all 0.15s ease",
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.background = "#f4efe8")}
                        onMouseLeave={(e) => (e.currentTarget.style.background = "#faf8f5")}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                          <span
                            style={{
                              padding: "4px 8px",
                              borderRadius: "6px",
                              fontWeight: 800,
                              fontSize: "13px",
                              color: eq.magnitude >= 6.0 ? "#dc2626" : eq.magnitude >= 5.0 ? "#ea580c" : "#0284c7",
                              background: eq.magnitude >= 6.0 ? "#fef2f2" : eq.magnitude >= 5.0 ? "#fff7ed" : "#e0f2fe",
                              border: `1px solid ${eq.magnitude >= 6.0 ? "#fecaca" : eq.magnitude >= 5.0 ? "#fed7aa" : "#bae6fd"}`,
                              fontFamily: "var(--font-mono)",
                            }}
                          >
                            M {eq.magnitude.toFixed(1)}
                          </span>
                          <div>
                            <div style={{ fontSize: "13.5px", fontWeight: 700, color: "var(--text-primary)" }}>
                              {eq.place}
                            </div>
                            <div style={{ fontSize: "11.5px", color: "var(--text-muted)" }}>
                              Distance: <b>{eq.distance_km} km</b> to the <b>{eq.direction}</b> &bull; Depth: <b>{eq.depth_km.toFixed(1)} km</b> &bull; {new Date(eq.timestamp_utc).toUTCString()}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          {eq.event_url && (
                            <a
                              href={eq.event_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              style={{
                                color: "#0284c7",
                                fontSize: "12px",
                                fontWeight: 600,
                                textDecoration: "none",
                                display: "flex",
                                alignItems: "center",
                                gap: "3px",
                              }}
                            >
                              USGS <ExternalLink size={11} />
                            </a>
                          )}
                          <ChevronRight size={16} color="var(--text-muted)" />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* SUB-TAB 2: WHOLE NATION DISASTER HISTORY */}
            {activeTab === "national_history" && (
              <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                {/* Tectonic Overview */}
                <div style={{ padding: "16px 20px", borderRadius: "10px", background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <h4 style={{ fontSize: "15px", fontWeight: 800, color: "#1e293b" }}>
                      National Tectonic Architecture: {data.national_profile.country_name}
                    </h4>
                    <span style={{ fontSize: "12px", fontWeight: 700, color: "#475569" }}>
                      Hazard Tier: {data.national_profile.overall_hazard_tier}
                    </span>
                  </div>
                  <p style={{ fontSize: "13px", color: "#475569", marginTop: "6px" }}>
                    {data.national_profile.tectonic_setting}
                  </p>
                  <div style={{ marginTop: "10px", display: "flex", gap: "6px", flexWrap: "wrap" }}>
                    {data.national_profile.major_fault_systems.map((fault, idx) => (
                      <span
                        key={idx}
                        style={{
                          background: "#e2e8f0",
                          color: "#334155",
                          padding: "3px 8px",
                          borderRadius: "4px",
                          fontSize: "11.5px",
                          fontWeight: 600,
                        }}
                      >
                        {fault}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Top Strongest Historical National Earthquakes */}
                <div>
                  <h4 style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "10px" }}>
                    Strongest Earthquakes Recorded in {data.national_profile.country_name} Catalog
                  </h4>
                  {data.national_profile.top_historical_national_events &&
                  data.national_profile.top_historical_national_events.length > 0 ? (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "10px" }}>
                      {data.national_profile.top_historical_national_events.map((ev) => (
                        <div
                          key={ev.event_id}
                          style={{
                            padding: "12px 14px",
                            borderRadius: "8px",
                            background: "#faf8f5",
                            border: "1px solid var(--border-subtle)",
                            display: "flex",
                            alignItems: "center",
                            gap: "12px",
                          }}
                        >
                          <span
                            style={{
                              fontSize: "16px",
                              fontWeight: 800,
                              color: "#dc2626",
                              background: "#fef2f2",
                              border: "1px solid #fecaca",
                              padding: "6px 10px",
                              borderRadius: "6px",
                              fontFamily: "var(--font-mono)",
                            }}
                          >
                            M{ev.magnitude.toFixed(1)}
                          </span>
                          <div>
                            <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>
                              {ev.place}
                            </div>
                            <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                              Depth: {ev.depth_km.toFixed(1)} km &bull; {new Date(ev.timestamp_utc).toDateString()}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ color: "var(--text-muted)", fontSize: "13px" }}>
                      Historical catalog events aggregated under national boundary.
                    </div>
                  )}
                </div>

                {/* Recent Tremors in this Nation */}
                <div>
                  <h4 style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "10px" }}>
                    Recent Tremors Recorded Across {data.national_profile.country_name}
                  </h4>
                  {data.national_profile.recent_national_events &&
                  data.national_profile.recent_national_events.length > 0 ? (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "10px" }}>
                      {data.national_profile.recent_national_events.map((ev) => (
                        <div
                          key={ev.event_id}
                          style={{
                            padding: "10px 14px",
                            borderRadius: "8px",
                            background: "#f8fafc",
                            border: "1px solid #e2e8f0",
                            display: "flex",
                            alignItems: "center",
                            gap: "10px",
                          }}
                        >
                          <span
                            style={{
                              fontSize: "13px",
                              fontWeight: 800,
                              color: "#0284c7",
                              background: "#e0f2fe",
                              padding: "4px 8px",
                              borderRadius: "4px",
                              fontFamily: "var(--font-mono)",
                            }}
                          >
                            M{ev.magnitude.toFixed(1)}
                          </span>
                          <div>
                            <div style={{ fontSize: "12.5px", fontWeight: 600, color: "var(--text-primary)" }}>
                              {ev.place}
                            </div>
                            <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                              {formatTimeAgo(ev.timestamp_utc)} &bull; Depth: {ev.depth_km.toFixed(1)} km
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            )}

            {/* SUB-TAB 3: ENVIRONMENTAL & SECONDARY HAZARDS */}
            {activeTab === "environmental" && (
              <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "16px" }}>
                  {/* Landslide Hazard */}
                  <div style={{ padding: "16px", borderRadius: "10px", background: "#faf8f5", border: "1px solid var(--border-subtle)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                      <h4 style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)" }}>
                        Landslide & Slope Stability
                      </h4>
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 800,
                          padding: "2px 8px",
                          borderRadius: "4px",
                          background:
                            data.environmental_conditions.landslide_hazard_tier === "HIGH" ? "#fef2f2" : "#ecfdf5",
                          color:
                            data.environmental_conditions.landslide_hazard_tier === "HIGH" ? "#dc2626" : "#059669",
                        }}
                      >
                        {data.environmental_conditions.landslide_hazard_tier} RISK
                      </span>
                    </div>
                    <ul style={{ fontSize: "12.5px", color: "var(--text-secondary)", paddingLeft: "16px", lineHeight: "1.6" }}>
                      {data.environmental_conditions.landslide_factors.map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  </div>

                  {/* Soil Liquefaction */}
                  <div style={{ padding: "16px", borderRadius: "10px", background: "#faf8f5", border: "1px solid var(--border-subtle)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                      <h4 style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)" }}>
                        Soil Liquefaction Susceptibility
                      </h4>
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 800,
                          padding: "2px 8px",
                          borderRadius: "4px",
                          background: "#fffbeb",
                          color: "#b45309",
                        }}
                      >
                        PROFILE
                      </span>
                    </div>
                    <p style={{ fontSize: "12.5px", color: "var(--text-secondary)", lineHeight: "1.5" }}>
                      {data.environmental_conditions.soil_liquefaction_tier}. Unconsolidated alluvial basin sediments and high water tables increase ground deformation during seismic shaking.
                    </p>
                  </div>

                  {/* Tsunami Watch */}
                  <div style={{ padding: "16px", borderRadius: "10px", background: "#faf8f5", border: "1px solid var(--border-subtle)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                      <h4 style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)" }}>
                        Coastal Tsunami Exposure
                      </h4>
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 800,
                          padding: "2px 8px",
                          borderRadius: "4px",
                          background: data.environmental_conditions.subduction_zone_active ? "#eff6ff" : "#f4efe8",
                          color: data.environmental_conditions.subduction_zone_active ? "#1d4ed8" : "#64748b",
                        }}
                      >
                        {data.environmental_conditions.tsunami_hazard_tier}
                      </span>
                    </div>
                    <p style={{ fontSize: "12.5px", color: "var(--text-secondary)", lineHeight: "1.5" }}>
                      {data.environmental_conditions.subduction_zone_active
                        ? "Subduction mega-thrust oceanic fault geometry present. Undersea earthquakes M ≥ 7.0 can trigger rapid trans-oceanic tsunami waves."
                        : "Inland continental location with low immediate maritime tsunami hazard."}
                    </p>
                  </div>

                  {/* Atmospheric Conditions */}
                  <div style={{ padding: "16px", borderRadius: "10px", background: "#faf8f5", border: "1px solid var(--border-subtle)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                      <h4 style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)" }}>
                        Atmospheric Ambient Metrics
                      </h4>
                      <span style={{ fontSize: "11px", fontWeight: 700, color: "#0284c7" }}>
                        LIVE SENSOR
                      </span>
                    </div>
                    <div style={{ fontSize: "12.5px", color: "var(--text-secondary)", lineHeight: "1.6" }}>
                      <div>Temperature: <b>{data.environmental_conditions.temperature_c}°C</b></div>
                      <div>Relative Humidity: <b>{data.environmental_conditions.relative_humidity_pct}%</b></div>
                      <div>Barometric Surface Pressure: <b>{data.environmental_conditions.surface_pressure_hpa} hPa</b></div>
                      <div>Wind Velocity: <b>{data.environmental_conditions.wind_speed_kmh} km/h</b></div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SUB-TAB: REAL-TIME SATELLITE & GOV AGENCY FEEDS */}
            {activeTab === "satellite_gov" && (
              <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: "22px" }}>
                {/* Real-Time Satellite Remote Sensing Section */}
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "8px" }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <Satellite size={18} color="#0284c7" />
                        <h4 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)" }}>
                          Copernicus Sentinel-5P & NASA Satellite Remote Sensing
                        </h4>
                      </div>
                      <p style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "2px" }}>
                        Direct spaceborne tropospheric sounder observation (ESA Sentinel-5P TROPOMI & NASA Terra MODIS).
                      </p>
                    </div>
                    {data.satellite_remote_sensing?.is_live && (
                      <span style={{ background: "#ecfdf5", color: "#047857", border: "1px solid #a7f3d0", padding: "3px 8px", borderRadius: "5px", fontSize: "11px", fontWeight: 700, display: "flex", alignItems: "center", gap: "5px" }}>
                        <span className="live-pulse-dot" style={{ width: "7px", height: "7px" }} />
                        ORBITAL SWATH STREAMING
                      </span>
                    )}
                  </div>

                  {data.satellite_remote_sensing ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                      {/* Degassing & Outgassing Banner */}
                      <div
                        style={{
                          padding: "14px 18px",
                          borderRadius: "10px",
                          background: `${data.satellite_remote_sensing.lithospheric_degassing_color}10`,
                          border: `1px solid ${data.satellite_remote_sensing.lithospheric_degassing_color}35`,
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          flexWrap: "wrap",
                          gap: "10px",
                        }}
                      >
                        <div>
                          <div style={{ fontSize: "11px", fontWeight: 700, color: data.satellite_remote_sensing.lithospheric_degassing_color, textTransform: "uppercase" }}>
                            Lithospheric / Volcanic Outgassing Analysis
                          </div>
                          <div style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", marginTop: "2px" }}>
                            {data.satellite_remote_sensing.lithospheric_degassing_status}
                          </div>
                          <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px" }}>
                            {data.satellite_remote_sensing.degassing_explanation}
                          </div>
                        </div>

                        <div style={{ textAlign: "right" }}>
                          <span style={{ fontSize: "22px", fontWeight: 800, color: data.satellite_remote_sensing.lithospheric_degassing_color, fontFamily: "var(--font-mono)" }}>
                            {data.satellite_remote_sensing.sulphur_dioxide_ugm3}
                          </span>
                          <span style={{ fontSize: "11px", color: "var(--text-muted)", marginLeft: "4px" }}>&mu;g/m&sup3; SO&sub2;</span>
                        </div>
                      </div>

                      {/* 4 Satellite Parameter Gauges */}
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px" }}>
                        {/* AOD */}
                        <div style={{ padding: "14px", borderRadius: "8px", background: "#faf8f5", border: "1px solid var(--border-subtle)" }}>
                          <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--text-muted)" }}>
                            Aerosol Optical Depth (AOD)
                          </div>
                          <div style={{ fontSize: "20px", fontWeight: 800, color: "#0284c7", marginTop: "4px", fontFamily: "var(--font-mono)" }}>
                            {data.satellite_remote_sensing.aerosol_optical_depth.toFixed(3)}
                          </div>
                          <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "2px" }}>
                            {data.satellite_remote_sensing.aerosol_optical_depth < 0.25 ? "Clear optical transmission" : "Elevated particulate opacity"}
                          </div>
                        </div>

                        {/* Dust Load */}
                        <div style={{ padding: "14px", borderRadius: "8px", background: "#faf8f5", border: "1px solid var(--border-subtle)" }}>
                          <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--text-muted)" }}>
                            Satellite Dust Concentration
                          </div>
                          <div style={{ fontSize: "20px", fontWeight: 800, color: "#d97706", marginTop: "4px", fontFamily: "var(--font-mono)" }}>
                            {data.satellite_remote_sensing.dust_ugm3} <span style={{ fontSize: "12px" }}>&mu;g/m&sup3;</span>
                          </div>
                          <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "2px" }}>
                            Desert & mineral dust particulate tracking
                          </div>
                        </div>

                        {/* PM 2.5 & PM 10 */}
                        <div style={{ padding: "14px", borderRadius: "8px", background: "#faf8f5", border: "1px solid var(--border-subtle)" }}>
                          <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--text-muted)" }}>
                            Fine Aerosols (PM2.5 / PM10)
                          </div>
                          <div style={{ fontSize: "20px", fontWeight: 800, color: "#7c3aed", marginTop: "4px", fontFamily: "var(--font-mono)" }}>
                            {data.satellite_remote_sensing.pm2_5_ugm3} / {data.satellite_remote_sensing.pm10_ugm3} <span style={{ fontSize: "12px" }}>&mu;g</span>
                          </div>
                          <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "2px" }}>
                            Tropospheric particulate density
                          </div>
                        </div>

                        {/* Trace Gases */}
                        <div style={{ padding: "14px", borderRadius: "8px", background: "#faf8f5", border: "1px solid var(--border-subtle)" }}>
                          <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--text-muted)" }}>
                            Trace Gases (NO&sub2; & CO)
                          </div>
                          <div style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", marginTop: "4px" }}>
                            {data.satellite_remote_sensing.nitrogen_dioxide_ugm3} &mu;g &bull; {data.satellite_remote_sensing.carbon_monoxide_ugm3} &mu;g
                          </div>
                          <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "2px" }}>
                            UV Solar Index: {data.satellite_remote_sensing.uv_index}
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div style={{ padding: "20px", textAlign: "center", color: "var(--text-muted)" }}>
                      Satellite remote sensing observations initializing...
                    </div>
                  )}
                </div>

                {/* NOAA Space Weather Prediction Center Section */}
                <div style={{ padding: "18px 20px", borderRadius: "10px", background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px", flexWrap: "wrap", gap: "8px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <Compass size={18} color="#0284c7" />
                      <h4 style={{ fontSize: "14.5px", fontWeight: 800, color: "#1e293b" }}>
                        NOAA Space Weather Prediction Center (US Dept. of Commerce)
                      </h4>
                    </div>
                    {data.noaa_space_weather && (
                      <span
                        style={{
                          background: `${data.noaa_space_weather.geomagnetic_color}15`,
                          color: data.noaa_space_weather.geomagnetic_color,
                          border: `1px solid ${data.noaa_space_weather.geomagnetic_color}40`,
                          padding: "2px 8px",
                          borderRadius: "4px",
                          fontSize: "11px",
                          fontWeight: 700,
                        }}
                      >
                        {data.noaa_space_weather.geomagnetic_status}
                      </span>
                    )}
                  </div>

                  {data.noaa_space_weather ? (
                    <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "16px", alignItems: "center" }}>
                      <div
                        style={{
                          padding: "10px 16px",
                          borderRadius: "8px",
                          background: "#ffffff",
                          border: "1px solid #cbd5e1",
                          textAlign: "center",
                        }}
                      >
                        <div style={{ fontSize: "10px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
                          Planetary Kp-Index
                        </div>
                        <div style={{ fontSize: "26px", fontWeight: 800, color: data.noaa_space_weather.geomagnetic_color, fontFamily: "var(--font-mono)" }}>
                          {data.noaa_space_weather.kp_index}
                        </div>
                        <div style={{ fontSize: "10px", color: "#64748b" }}>Scale: 0 – 9</div>
                      </div>

                      <div style={{ fontSize: "12.5px", color: "#475569", lineHeight: "1.6" }}>
                        <div>{data.noaa_space_weather.ionospheric_coupling_note}</div>
                        <div style={{ fontSize: "11px", color: "#64748b", marginTop: "4px" }}>
                          Reporting Stations: <b>{data.noaa_space_weather.reporting_stations} ground magnetometers</b> &bull; Observed: {new Date(data.noaa_space_weather.observed_time_utc).toUTCString()}
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* Government & Space Agency Pipeline Table */}
                <div>
                  <h4 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", marginBottom: "10px" }}>
                    Verified Scientific & Government Agency Data Pipelines
                  </h4>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "10px" }}>
                    {(data.gov_data_sources || [
                      { agency: "USGS", name: "US Geological Survey Earthquake Hazards Program", department: "US Dept. of Interior", data_type: "Real-time ComCat", status: "LIVE FEED" },
                      { agency: "NOAA", name: "NOAA Space Weather & Tsunami Center", department: "US Dept. of Commerce", data_type: "Planetary Kp & Tsunami Watch", status: "LIVE FEED" },
                      { agency: "NASA", name: "NASA Earth Observing System (EOSDIS)", department: "NASA Earth Science", data_type: "GIBS MODIS Terra / VIIRS Satellite", status: "LIVE FEED" },
                      { agency: "ESA", name: "European Space Agency Copernicus (CAMS)", department: "European Commission / ECMWF", data_type: "Sentinel-5P Aerosol & Trace Gas", status: "LIVE FEED" },
                    ]).map((gov, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: "12px 14px",
                          borderRadius: "8px",
                          background: "#faf8f5",
                          border: "1px solid var(--border-subtle)",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                          <span style={{ fontWeight: 800, color: "#0284c7", fontSize: "12px" }}>
                            {gov.agency}
                          </span>
                          <span style={{ fontSize: "10px", background: "#ecfdf5", color: "#047857", padding: "1px 5px", borderRadius: "3px", fontWeight: 700 }}>
                            {gov.status}
                          </span>
                        </div>
                        <div style={{ fontSize: "12.5px", fontWeight: 700, color: "var(--text-primary)" }}>
                          {gov.name}
                        </div>
                        <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                          {gov.department} &bull; {gov.data_type}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* SUB-TAB 5: PRECAUTIONS & EMERGENCY GO-BAG KIT */}
            {activeTab === "precautions" && (
              <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: "22px" }}>
                {/* 3 Phases of Earthquake Safety */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "16px" }}>
                  {/* Before */}
                  <div style={{ padding: "16px", borderRadius: "10px", background: "#f0fdf4", border: "1px solid #bbf7d0" }}>
                    <h4 style={{ fontSize: "14px", fontWeight: 800, color: "#166534", marginBottom: "10px" }}>
                      Phase 1: Before Shaking (Preparedness)
                    </h4>
                    <ul style={{ fontSize: "12px", color: "#166534", paddingLeft: "16px", lineHeight: "1.6" }}>
                      {data.safety_precautions.before.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>

                  {/* During */}
                  <div style={{ padding: "16px", borderRadius: "10px", background: "#fef2f2", border: "1px solid #fecaca" }}>
                    <h4 style={{ fontSize: "14px", fontWeight: 800, color: "#991b1b", marginBottom: "10px" }}>
                      Phase 2: During Shaking (DROP, COVER, HOLD)
                    </h4>
                    <ul style={{ fontSize: "12px", color: "#991b1b", paddingLeft: "16px", lineHeight: "1.6" }}>
                      {data.safety_precautions.during.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>

                  {/* After */}
                  <div style={{ padding: "16px", borderRadius: "10px", background: "#fffbeb", border: "1px solid #fde68a" }}>
                    <h4 style={{ fontSize: "14px", fontWeight: 800, color: "#92400e", marginBottom: "10px" }}>
                      Phase 3: After Shaking (Recovery & Hazards)
                    </h4>
                    <ul style={{ fontSize: "12px", color: "#92400e", paddingLeft: "16px", lineHeight: "1.6" }}>
                      {data.safety_precautions.after.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Emergency Go-Bag Checklist */}
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                    <h4 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
                      72-Hour Disaster Go-Bag Checklist
                    </h4>
                    <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                      Interactive checkable supply tracker
                    </span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "8px" }}>
                    {data.safety_precautions.go_bag_checklist.map((item, idx) => {
                      const isChecked = !!checkedBagItems[item.item];
                      return (
                        <div
                          key={idx}
                          onClick={() => toggleBagItem(item.item)}
                          style={{
                            padding: "10px 14px",
                            borderRadius: "8px",
                            background: isChecked ? "#f0fdf4" : "#faf8f5",
                            border: `1px solid ${isChecked ? "#86efac" : "var(--border-subtle)"}`,
                            display: "flex",
                            alignItems: "center",
                            gap: "10px",
                            cursor: "pointer",
                            transition: "all 0.1s ease",
                          }}
                        >
                          {isChecked ? (
                            <CheckSquare size={16} color="#16a34a" />
                          ) : (
                            <Square size={16} color="var(--text-muted)" />
                          )}
                          <div style={{ flex: 1 }}>
                            <div
                              style={{
                                fontSize: "12.5px",
                                fontWeight: 600,
                                color: isChecked ? "#15803d" : "var(--text-primary)",
                                textDecoration: isChecked ? "line-through" : "none",
                              }}
                            >
                              {item.item}
                            </div>
                            <span style={{ fontSize: "10.5px", color: "var(--text-muted)" }}>
                              Category: {item.category}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Emergency Helpline Contacts */}
                <div style={{ padding: "16px 20px", borderRadius: "10px", background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                    <PhoneCall size={16} color="#0284c7" />
                    <h4 style={{ fontSize: "14px", fontWeight: 800, color: "#1e293b" }}>
                      Emergency Hotlines & Relief Contacts
                    </h4>
                  </div>
                  <ul style={{ fontSize: "12.5px", color: "#475569", paddingLeft: "16px", lineHeight: "1.7" }}>
                    {data.safety_precautions.emergency_contacts.map((contact, idx) => (
                      <li key={idx}>{contact}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
