import React, { useEffect, useRef, useState, useCallback } from "react";
import L from "leaflet";
import { Globe, Maximize2, Minimize2, MousePointer, RotateCcw } from "lucide-react";

import type { AnalyzedLocationData } from "./LocationIntelView";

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

interface EarthquakeMapProps {
  earthquakes: EarthquakeItem[];
  selectedEvent?: EarthquakeItem | null;
  onSelectEvent?: (event: EarthquakeItem) => void;
  analyzedLocation?: AnalyzedLocationData | null;
}

// 100% Free, Public, Open Source Tile Providers (Zero API Key Required)
const BASEMAP_TILES = {
  osm: {
    name: "OpenStreetMap",
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    options: {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
      noWrap: false, // Infinite continuous horizontal wrapping around the globe
    },
  },
  topo: {
    name: "Topographic (ESRI)",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
    options: {
      attribution:
        'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ, TomTom, Intermap, USGS, FAO, NPS',
      maxZoom: 18,
      noWrap: false,
    },
  },
  satellite: {
    name: "Satellite Hybrid (ESRI)",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    // Reference Boundaries, Country Names, and City Labels Overlay
    labelsUrl:
      "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
    options: {
      attribution:
        'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping',
      maxZoom: 18,
      noWrap: false,
    },
    labelsOptions: {
      attribution: 'Labels &copy; Esri',
      maxZoom: 18,
      noWrap: false,
    },
  },
  nasa_modis: {
    name: "NASA Daily Satellite (Terra MODIS)",
    url: "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_CorrectedReflectance_TrueColor/default/default/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg",
    labelsUrl:
      "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
    options: {
      attribution:
        'Imagery &copy; <a href="https://earthdata.nasa.gov/eosdis">NASA EOSDIS GIBS</a> / Terra MODIS',
      maxZoom: 9,
      noWrap: false,
    },
    labelsOptions: {
      attribution: "Labels &copy; Esri",
      maxZoom: 18,
      noWrap: false,
    },
  },
  nasa_night: {
    name: "NASA Night Lights (VIIRS)",
    url: "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_SNPP_DayNightBand_ENCC/default/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpg",
    options: {
      attribution:
        'Imagery &copy; <a href="https://earthdata.nasa.gov/eosdis">NASA Earth Observatory / NOAA</a> Suomi NPP VIIRS',
      maxZoom: 8,
      noWrap: false,
    },
  },
};

export const EarthquakeMap: React.FC<EarthquakeMapProps> = ({
  earthquakes,
  selectedEvent,
  onSelectEvent,
  analyzedLocation,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const currentTileLayerRef = useRef<L.TileLayer | null>(null);
  const labelsTileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const locationLayerRef = useRef<L.LayerGroup | null>(null);

  const [basemapKey, setBasemapKey] = useState<
    "osm" | "topo" | "satellite" | "nasa_modis" | "nasa_night"
  >("osm");
  const [minMagFilter, setMinMagFilter] = useState<number>(0);
  const [scrollZoomEnabled, setScrollZoomEnabled] = useState<boolean>(true); // Scroll zoom enabled by default for easy zooming
  const [isMinimized, setIsMinimized] = useState<boolean>(false); // Default to full previous 560px size
  const [initError, setInitError] = useState<string | null>(null);

  // Trigger Leaflet layout recalculation whenever container dimensions shift
  const handleInvalidateSize = useCallback(() => {
    try {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.invalidateSize();
      }
    } catch (e) {
      console.warn("invalidateSize error:", e);
    }
  }, []);

  // Initialize Map safely (full global continuous scroll and zoom)
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;

    // Step 1: Clean up any previous instance cleanly
    if (mapInstanceRef.current) {
      try {
        mapInstanceRef.current.remove();
      } catch (e) {
        console.warn("Cleanup previous map:", e);
      }
      mapInstanceRef.current = null;
    }

    // Step 2: Clear Leaflet stamp to prevent "Map container is already initialized"
    if ((container as any)._leaflet_id) {
      (container as any)._leaflet_id = null;
    }

    let map: L.Map | null = null;
    try {
      map = L.map(container, {
        center: [15.0, 0.0],
        zoom: 2,
        minZoom: 1, // Allows zooming all the way out to view the entire global map!
        maxZoom: 18,
        worldCopyJump: true, // Smooth infinite continuous horizontal scrolling across the Pacific/Atlantic
        scrollWheelZoom: true, // Scroll wheel zoom active for full navigation
        touchZoom: true,
        dragging: true,
        inertia: true,
        inertiaDeceleration: 3000,
        zoomControl: true,
      });
      mapInstanceRef.current = map;
    } catch (err: any) {
      console.warn("Primary map init failed, resetting container:", err);
      try {
        container.innerHTML = "";
        (container as any)._leaflet_id = null;
        map = L.map(container, {
          center: [15.0, 0.0],
          zoom: 2,
          minZoom: 1,
          maxZoom: 18,
          worldCopyJump: true,
          scrollWheelZoom: true,
          touchZoom: true,
          dragging: true,
          inertia: true,
          zoomControl: true,
        });
        mapInstanceRef.current = map;
      } catch (fatalErr: any) {
        console.error("Fatal map init error:", fatalErr);
        setInitError(fatalErr?.message || "Failed to initialize map canvas");
        return;
      }
    }

    if (!map) return;

    // Add initial basemap tile layer
    try {
      const initialTile = L.tileLayer(
        BASEMAP_TILES.osm.url,
        BASEMAP_TILES.osm.options
      ).addTo(map);
      currentTileLayerRef.current = initialTile;

      const markersGroup = L.layerGroup().addTo(map);
      markersLayerRef.current = markersGroup;

      const locGroup = L.layerGroup().addTo(map);
      locationLayerRef.current = locGroup;
    } catch (tileErr) {
      console.error("Tile layer init error:", tileErr);
    }

    // ResizeObserver for responsive layout updates
    let resizeObserver: ResizeObserver | null = null;
    try {
      resizeObserver = new ResizeObserver(() => {
        handleInvalidateSize();
      });
      resizeObserver.observe(container);
    } catch (obsErr) {
      console.warn("ResizeObserver error:", obsErr);
    }

    window.addEventListener("resize", handleInvalidateSize);

    const t1 = setTimeout(handleInvalidateSize, 100);
    const t2 = setTimeout(handleInvalidateSize, 400);
    const t3 = setTimeout(handleInvalidateSize, 1000);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener("resize", handleInvalidateSize);
      if (mapInstanceRef.current) {
        try {
          mapInstanceRef.current.remove();
        } catch (e) {
          // ignore cleanup errors on unmount
        }
        mapInstanceRef.current = null;
      }
      if ((container as any)._leaflet_id) {
        (container as any)._leaflet_id = null;
      }
    };
  }, [handleInvalidateSize]);

  // Toggle scroll wheel zoom safely
  const toggleScrollZoom = () => {
    if (!mapInstanceRef.current) return;
    try {
      if (scrollZoomEnabled) {
        mapInstanceRef.current.scrollWheelZoom.disable();
        setScrollZoomEnabled(false);
      } else {
        mapInstanceRef.current.scrollWheelZoom.enable();
        setScrollZoomEnabled(true);
      }
    } catch (e) {
      console.warn("Toggle scroll zoom error:", e);
    }
  };

  // Toggle Minimize / Expand map view
  const toggleMinimizeView = () => {
    setIsMinimized((prev) => !prev);
    setTimeout(handleInvalidateSize, 280);
    setTimeout(handleInvalidateSize, 500);
  };

  // View entire globe at once
  const handleFullGlobalView = () => {
    if (!mapInstanceRef.current) return;
    try {
      mapInstanceRef.current.setView([15.0, 10.0], 1.5, { animate: true });
      handleInvalidateSize();
    } catch (e) {
      console.warn("Global view error:", e);
    }
  };

  // Reset map view to standard zoom
  const handleResetView = () => {
    if (!mapInstanceRef.current) return;
    try {
      mapInstanceRef.current.setView([20.0, 0.0], 2, { animate: true });
      handleInvalidateSize();
    } catch (e) {
      console.warn("Reset view error:", e);
    }
  };

  // Switch basemap layer dynamically (including Satellite Labels overlay!)
  useEffect(() => {
    if (!mapInstanceRef.current) return;

    try {
      // Remove previous base tile layer
      if (currentTileLayerRef.current) {
        mapInstanceRef.current.removeLayer(currentTileLayerRef.current);
        currentTileLayerRef.current = null;
      }
      // Remove previous labels overlay layer if any
      if (labelsTileLayerRef.current) {
        mapInstanceRef.current.removeLayer(labelsTileLayerRef.current);
        labelsTileLayerRef.current = null;
      }

      const config = BASEMAP_TILES[basemapKey];
      const newTileLayer = L.tileLayer(config.url, config.options).addTo(
        mapInstanceRef.current
      );
      currentTileLayerRef.current = newTileLayer;

      // If Satellite view, add the Country Names, Boundaries, and Places reference overlay layer!
      if ("labelsUrl" in config && config.labelsUrl) {
        const labelsLayer = L.tileLayer(
          config.labelsUrl,
          (config as any).labelsOptions
        ).addTo(mapInstanceRef.current);
        labelsTileLayerRef.current = labelsLayer;
      }

      handleInvalidateSize();
    } catch (e) {
      console.warn("Switch basemap error:", e);
    }
  }, [basemapKey, handleInvalidateSize]);

  // Filter earthquakes based on selected minimum magnitude
  const visibleEarthquakes = earthquakes.filter(
    (eq) => (Number(eq.magnitude) || 0) >= minMagFilter
  );

  // Update markers safely whenever earthquake list or filter changes
  useEffect(() => {
    if (!markersLayerRef.current || !mapInstanceRef.current) return;

    try {
      markersLayerRef.current.clearLayers();

      visibleEarthquakes.forEach((eq) => {
        try {
          const lat = Number(eq.latitude);
          const lon = Number(eq.longitude);
          const mag = Number(eq.magnitude) || 3.0;

          if (isNaN(lat) || isNaN(lon)) return;
          if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return;

          let color = "#0284c7"; // Cyan / Blue < 4.0
          let fillColor = "#38bdf8";

          if (mag >= 6.0) {
            color = "#b91c1c"; // Severe Crimson
            fillColor = "#ef4444";
          } else if (mag >= 5.0) {
            color = "#c2410c"; // High Orange
            fillColor = "#f97316";
          } else if (mag >= 4.0) {
            color = "#b45309"; // Moderate Amber
            fillColor = "#f59e0b";
          }

          const radius = Math.max(4.5, (mag - 2.0) * 3.8);

          const marker = L.circleMarker([lat, lon], {
            radius: radius,
            color: color,
            weight: 1.5,
            fillColor: fillColor,
            fillOpacity: 0.75,
          });

          const formattedTime = eq.timestamp_utc
            ? new Date(eq.timestamp_utc).toUTCString()
            : "Recorded Time";

          const depthVal = eq.depth_km != null ? Number(eq.depth_km).toFixed(1) : "N/A";

          const popupHtml = `
            <div style="color: #1e2229; font-family: 'Inter', -apple-system, sans-serif; font-size: 13px; line-height: 1.4; padding: 4px;">
              <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px;">
                <span style="font-size: 16px; font-weight: 800; color: ${color};">
                  M ${mag.toFixed(1)} ${eq.magnitude_type ? `<span style="font-size: 11px; font-weight: 600; color: #6b7280;">(${eq.magnitude_type.toUpperCase()})</span>` : ""}
                </span>
                <span style="font-size: 11px; background: #f4efe8; color: #4b5563; padding: 2px 6px; border-radius: 4px; font-weight: 600;">
                  Depth: ${depthVal} km
                </span>
              </div>
              <div style="font-weight: 600; color: #1e2229; margin-bottom: 4px; font-size: 13.5px;">${eq.place || "Unknown Location"}</div>
              <div style="color: #6b7280; font-size: 11.5px; margin-bottom: 4px;">
                Coords: <b>${lat.toFixed(3)}°</b>, <b>${lon.toFixed(3)}°</b>
              </div>
              <div style="color: #4b5563; font-size: 11px; border-top: 1px solid #f4efe8; padding-top: 4px; margin-top: 4px;">
                Recorded: ${formattedTime}
              </div>
              ${
                eq.event_url
                  ? `<div style="margin-top: 6px;">
                      <a href="${eq.event_url}" target="_blank" rel="noopener noreferrer" style="color: #0284c7; font-weight: 600; text-decoration: none; font-size: 12px;">
                        View on USGS ComCat &rarr;
                      </a>
                     </div>`
                  : ""
              }
            </div>
          `;

          marker.bindPopup(popupHtml);
          marker.bindTooltip(`M${mag.toFixed(1)} — ${eq.place || ""}`, {
            direction: "top",
            opacity: 0.95,
          });

          marker.on("click", () => {
            if (onSelectEvent) onSelectEvent(eq);
          });

          marker.addTo(markersLayerRef.current!);
        } catch (markerErr) {
          console.warn("Failed to render individual marker:", markerErr);
        }
      });
    } catch (e) {
      console.warn("Failed to populate markers:", e);
    }
  }, [visibleEarthquakes, onSelectEvent]);

  // Focus map when selected event changes
  useEffect(() => {
    if (selectedEvent && mapInstanceRef.current) {
      try {
        const lat = Number(selectedEvent.latitude);
        const lon = Number(selectedEvent.longitude);
        if (!isNaN(lat) && !isNaN(lon)) {
          mapInstanceRef.current.flyTo([lat, lon], 6, { duration: 1.2 });
        }
      } catch (e) {
        console.warn("FlyTo error:", e);
      }
    }
  }, [selectedEvent]);

  // Render Analyzed Location Beacon, Radius Circle, and Trajectory Line to Nearest Epicenter
  useEffect(() => {
    if (!locationLayerRef.current || !mapInstanceRef.current) return;

    try {
      locationLayerRef.current.clearLayers();

      if (!analyzedLocation) return;

      const lat = Number(analyzedLocation.coordinates?.latitude);
      const lon = Number(analyzedLocation.coordinates?.longitude);
      if (isNaN(lat) || isNaN(lon)) return;

      // 1. Pulsing Location Beacon Pin
      const beaconIcon = L.divIcon({
        className: "custom-location-beacon",
        html: `
          <div class="beacon-outer-pulse"></div>
          <div class="beacon-center-pin">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 2a8 8 0 0 0-8 8c0 5.25 8 12 8 12s8-6.75 8-12a8 8 0 0 0-8-8z"/>
              <circle cx="12" cy="10" r="3"/>
            </svg>
          </div>
        `,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });

      const beaconMarker = L.marker([lat, lon], {
        icon: beaconIcon,
        zIndexOffset: 1200,
      }).addTo(locationLayerRef.current);

      const popupHtml = `
        <div style="font-family: 'Inter', sans-serif; padding: 6px; min-width: 200px;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px;">
            <span style="font-size: 11px; background: #e0f2fe; color: #0284c7; padding: 2px 6px; border-radius: 4px; font-weight: 700;">
              TARGET LOCATION
            </span>
            <span style="font-size: 11px; color: #6b7280;">${analyzedLocation.radius_km} km zone</span>
          </div>
          <div style="font-weight: 800; font-size: 15px; color: #1e2229; margin-bottom: 2px;">
            ${analyzedLocation.city}, ${analyzedLocation.country}
          </div>
          <div style="font-size: 11.5px; color: #6b7280; margin-bottom: 6px;">
            Coords: ${lat.toFixed(3)}°, ${lon.toFixed(3)}°
          </div>
          <div style="padding: 4px 8px; border-radius: 5px; background: ${analyzedLocation.warning_status?.color || '#0284c7'}15; color: ${analyzedLocation.warning_status?.color || '#0284c7'}; font-weight: 700; font-size: 11.5px; border: 1px solid ${analyzedLocation.warning_status?.color || '#0284c7'}40;">
            ${analyzedLocation.warning_status?.level || 'MONITORED'}
          </div>
          ${
            analyzedLocation.nearest_event
              ? `
            <div style="font-size: 11.5px; margin-top: 6px; color: #374151; border-top: 1px solid #f4efe8; padding-top: 5px;">
              Nearest: <b>${analyzedLocation.nearest_event.distance_km} km (${analyzedLocation.nearest_event.direction})</b> &bull; M${analyzedLocation.nearest_event.magnitude.toFixed(1)}
            </div>
          `
              : ""
          }
        </div>
      `;

      beaconMarker.bindPopup(popupHtml);
      beaconMarker.bindTooltip(`${analyzedLocation.city} (${analyzedLocation.warning_status?.level || 'Active'})`, {
        direction: "top",
        offset: [0, -14],
      });

      // 2. Translucent Search Radius Circle
      L.circle([lat, lon], {
        radius: (analyzedLocation.radius_km || 300) * 1000,
        color: "#0284c7",
        weight: 1.5,
        dashArray: "6, 6",
        fillColor: "#0284c7",
        fillOpacity: 0.05,
      }).addTo(locationLayerRef.current);

      // 3. Trajectory Line to Nearest Earthquake Epicenter
      if (analyzedLocation.nearest_event) {
        const nLat = Number(analyzedLocation.nearest_event.latitude);
        const nLon = Number(analyzedLocation.nearest_event.longitude);
        if (!isNaN(nLat) && !isNaN(nLon)) {
          const lineColor =
            analyzedLocation.nearest_event.magnitude >= 6.0
              ? "#dc2626"
              : analyzedLocation.nearest_event.magnitude >= 5.0
              ? "#ea580c"
              : "#0284c7";

          L.polyline([[lat, lon], [nLat, nLon]], {
            color: lineColor,
            weight: 2.5,
            dashArray: "6, 8",
            opacity: 0.9,
          }).addTo(locationLayerRef.current);

          // Midpoint distance label
          const midLat = (lat + nLat) / 2;
          const midLon = (lon + nLon) / 2;

          L.tooltip({
            permanent: true,
            direction: "center",
            className: "leaflet-distance-tooltip",
          })
            .setContent(
              `⚡ ${analyzedLocation.nearest_event.distance_km} km to M${analyzedLocation.nearest_event.magnitude.toFixed(1)}`
            )
            .setLatLng([midLat, midLon])
            .addTo(locationLayerRef.current);
        }
      }

      // Fly smoothly to target location
      mapInstanceRef.current.flyTo([lat, lon], 7, { duration: 1.2 });
    } catch (err) {
      console.warn("Analyzed location layer render warning:", err);
    }
  }, [analyzedLocation]);

  if (initError) {
    return (
      <div style={{ padding: "40px", textAlign: "center", background: "#fef2f2", borderRadius: "10px", border: "1px solid #fecaca" }}>
        <h4 style={{ color: "#dc2626", fontWeight: 700 }}>Map Initialization Issue</h4>
        <p style={{ color: "#7f1d1d", fontSize: "13px", marginTop: "6px" }}>{initError}</p>
        <button
          onClick={() => {
            setInitError(null);
            if (mapContainerRef.current) {
              (mapContainerRef.current as any)._leaflet_id = null;
            }
          }}
          style={{ marginTop: "12px", padding: "6px 14px", background: "#0284c7", color: "#fff", border: "none", borderRadius: "6px", cursor: "pointer" }}
        >
          Re-initialize Map
        </button>
      </div>
    );
  }

  return (
    <div style={{ position: "relative", width: "100%", overflow: "hidden", borderRadius: "12px" }}>
      {/* Top Left: Magnitude Filters */}
      <div
        style={{
          position: "absolute",
          top: "12px",
          left: "54px", // Positioned to the right of standard Leaflet +/- zoom controls
          zIndex: 1000,
          background: "rgba(255, 255, 255, 0.95)",
          backdropFilter: "blur(6px)",
          border: "1px solid var(--border-subtle)",
          padding: "5px 10px",
          borderRadius: "8px",
          boxShadow: "var(--shadow-card)",
          display: "flex",
          alignItems: "center",
          gap: "6px",
          fontSize: "12px",
          flexWrap: "wrap",
        }}
      >
        <span style={{ fontWeight: 600, color: "var(--text-secondary)" }}>
          Filter:
        </span>
        <button
          onClick={() => setMinMagFilter(0)}
          style={{
            background: minMagFilter === 0 ? "#0284c7" : "#f4efe8",
            color: minMagFilter === 0 ? "#ffffff" : "var(--text-primary)",
            border: "none",
            borderRadius: "4px",
            padding: "3px 8px",
            fontWeight: 600,
            cursor: "pointer",
            fontSize: "11px",
          }}
        >
          All ({earthquakes.length})
        </button>
        <button
          onClick={() => setMinMagFilter(4.0)}
          style={{
            background: minMagFilter === 4.0 ? "#d97706" : "#f4efe8",
            color: minMagFilter === 4.0 ? "#ffffff" : "var(--text-primary)",
            border: "none",
            borderRadius: "4px",
            padding: "3px 8px",
            fontWeight: 600,
            cursor: "pointer",
            fontSize: "11px",
          }}
        >
          M &ge; 4.0
        </button>
        <button
          onClick={() => setMinMagFilter(5.0)}
          style={{
            background: minMagFilter === 5.0 ? "#ea580c" : "#f4efe8",
            color: minMagFilter === 5.0 ? "#ffffff" : "var(--text-primary)",
            border: "none",
            borderRadius: "4px",
            padding: "3px 8px",
            fontWeight: 600,
            cursor: "pointer",
            fontSize: "11px",
          }}
        >
          M &ge; 5.0
        </button>
        <button
          onClick={() => setMinMagFilter(6.0)}
          style={{
            background: minMagFilter === 6.0 ? "#dc2626" : "#f4efe8",
            color: minMagFilter === 6.0 ? "#ffffff" : "var(--text-primary)",
            border: "none",
            borderRadius: "4px",
            padding: "3px 8px",
            fontWeight: 600,
            cursor: "pointer",
            fontSize: "11px",
          }}
        >
          M &ge; 6.0+
        </button>
      </div>

      {/* Top Right: Basemap Selector + Global View + View Resize + Scroll Zoom Toggle */}
      <div
        style={{
          position: "absolute",
          top: "12px",
          right: "12px",
          zIndex: 1000,
          background: "rgba(255, 255, 255, 0.95)",
          backdropFilter: "blur(6px)",
          border: "1px solid var(--border-subtle)",
          padding: "5px 8px",
          borderRadius: "8px",
          boxShadow: "var(--shadow-card)",
          display: "flex",
          alignItems: "center",
          gap: "6px",
          fontSize: "12px",
          flexWrap: "wrap",
        }}
      >
        {/* Basemap Options */}
        <span style={{ fontWeight: 600, color: "var(--text-secondary)", marginRight: "2px" }}>
          Map:
        </span>
        <button
          onClick={() => setBasemapKey("osm")}
          style={{
            background: basemapKey === "osm" ? "#0284c7" : "#f4efe8",
            color: basemapKey === "osm" ? "#ffffff" : "var(--text-primary)",
            border: "none",
            borderRadius: "4px",
            padding: "3px 7px",
            fontWeight: 600,
            cursor: "pointer",
            fontSize: "11px",
          }}
        >
          Street
        </button>
        <button
          onClick={() => setBasemapKey("topo")}
          style={{
            background: basemapKey === "topo" ? "#0284c7" : "#f4efe8",
            color: basemapKey === "topo" ? "#ffffff" : "var(--text-primary)",
            border: "none",
            borderRadius: "4px",
            padding: "3px 7px",
            fontWeight: 600,
            cursor: "pointer",
            fontSize: "11px",
          }}
        >
          Topo
        </button>
        <button
          onClick={() => setBasemapKey("satellite")}
          title="Satellite Imagery with Country Names and Boundaries"
          style={{
            background: basemapKey === "satellite" ? "#0284c7" : "#f4efe8",
            color: basemapKey === "satellite" ? "#ffffff" : "var(--text-primary)",
            border: "none",
            borderRadius: "4px",
            padding: "3px 7px",
            fontWeight: 600,
            cursor: "pointer",
            fontSize: "11px",
          }}
        >
          Satellite
        </button>
        <button
          onClick={() => setBasemapKey("nasa_modis")}
          title="Real-Time Daily Satellite Imagery from NASA EOSDIS Terra MODIS"
          style={{
            background: basemapKey === "nasa_modis" ? "#0284c7" : "#f4efe8",
            color: basemapKey === "nasa_modis" ? "#ffffff" : "var(--text-primary)",
            border: "none",
            borderRadius: "4px",
            padding: "3px 7px",
            fontWeight: 600,
            cursor: "pointer",
            fontSize: "11px",
          }}
        >
          NASA Daily Sat
        </button>
        <button
          onClick={() => setBasemapKey("nasa_night")}
          title="NASA Earth at Night VIIRS City Lights"
          style={{
            background: basemapKey === "nasa_night" ? "#0284c7" : "#f4efe8",
            color: basemapKey === "nasa_night" ? "#ffffff" : "var(--text-primary)",
            border: "none",
            borderRadius: "4px",
            padding: "3px 7px",
            fontWeight: 600,
            cursor: "pointer",
            fontSize: "11px",
          }}
        >
          NASA Night
        </button>

        {/* Full Global View (All Continents at Once) */}
        <button
          onClick={handleFullGlobalView}
          title="View the entire global map across all continents at once"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "4px",
            background: "#e0f2fe",
            color: "#0284c7",
            border: "1px solid #bae6fd",
            borderRadius: "4px",
            padding: "3px 7px",
            fontSize: "11px",
            fontWeight: 700,
            cursor: "pointer",
            marginLeft: "2px",
          }}
        >
          <Globe size={12} />
          <span>Whole World</span>
        </button>

        {/* Minimize / Expand Map Height Toggle */}
        <button
          onClick={toggleMinimizeView}
          title={isMinimized ? "Expand Map View to Full (560px)" : "Compact Map View (380px)"}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "4px",
            background: "#f4efe8",
            color: "var(--text-primary)",
            border: "1px solid var(--border-subtle)",
            borderRadius: "4px",
            padding: "3px 7px",
            fontSize: "11px",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          {isMinimized ? <Maximize2 size={12} /> : <Minimize2 size={12} />}
          <span>{isMinimized ? "Full 560px" : "Compact"}</span>
        </button>

        {/* Scroll Zoom Toggle */}
        <button
          onClick={toggleScrollZoom}
          title={
            scrollZoomEnabled
              ? "Mouse Wheel Zoom is ACTIVE (scroll wheel zooms the map)"
              : "Mouse Wheel Zoom is PAUSED (scroll wheel scrolls the page)"
          }
          style={{
            display: "flex",
            alignItems: "center",
            gap: "4px",
            background: scrollZoomEnabled ? "#e0f2fe" : "#f4efe8",
            color: scrollZoomEnabled ? "#0284c7" : "var(--text-muted)",
            border: `1px solid ${scrollZoomEnabled ? "#bae6fd" : "var(--border-subtle)"}`,
            borderRadius: "4px",
            padding: "3px 7px",
            fontSize: "11px",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          <MousePointer size={12} />
          <span>Wheel: {scrollZoomEnabled ? "ON" : "OFF"}</span>
        </button>

        {/* Reset View Button */}
        <button
          onClick={handleResetView}
          title="Reset map to standard position"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "3px",
            background: "#f4efe8",
            color: "var(--text-primary)",
            border: "1px solid var(--border-subtle)",
            borderRadius: "4px",
            padding: "3px 7px",
            fontSize: "11px",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          <RotateCcw size={12} /> Reset
        </button>
      </div>

      {/* Map Canvas with dynamic Minimized/Expanded Height (Default 560px) */}
      <div
        ref={mapContainerRef}
        className={`map-container ${isMinimized ? "minimized" : "expanded"}`}
        style={{ width: "100%" }}
      />

      {/* Map Legend Overlay in White Vanilla Theme */}
      <div
        style={{
          position: "absolute",
          bottom: "16px",
          right: "16px",
          background: "rgba(255, 255, 255, 0.95)",
          backdropFilter: "blur(8px)",
          border: "1px solid var(--border-subtle)",
          padding: "8px 12px",
          borderRadius: "8px",
          boxShadow: "var(--shadow-card)",
          zIndex: 1000,
          fontSize: "11.5px",
          display: "flex",
          flexDirection: "column",
          gap: "5px",
          color: "var(--text-primary)",
        }}
      >
        <div style={{ fontWeight: 700, color: "var(--text-primary)", marginBottom: "1px" }}>
          Magnitude ({visibleEarthquakes.length} shown)
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span style={{ width: "11px", height: "11px", borderRadius: "50%", background: "#ef4444", border: "1px solid #b91c1c" }}></span>
          <span style={{ fontWeight: 500 }}>M 6.0+ Severe</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span style={{ width: "9px", height: "9px", borderRadius: "50%", background: "#f97316", border: "1px solid #c2410c" }}></span>
          <span style={{ fontWeight: 500 }}>M 5.0 – 5.9 High</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span style={{ width: "7px", height: "7px", borderRadius: "50%", background: "#f59e0b", border: "1px solid #b45309" }}></span>
          <span style={{ fontWeight: 500 }}>M 4.0 – 4.9 Moderate</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span style={{ width: "5px", height: "5px", borderRadius: "50%", background: "#38bdf8", border: "1px solid #0284c7" }}></span>
          <span style={{ fontWeight: 500 }}>M &lt; 4.0 Minor</span>
        </div>
      </div>
    </div>
  );
};
