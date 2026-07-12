"use client";

import { Minus, Plus, ScanLine } from "lucide-react";
import type {
  ExpressionSpecification,
  GeoJSONSource,
  Map as MapLibreMap,
  Popup as MapLibrePopup,
  StyleSpecification,
} from "maplibre-gl";
import type { Feature, FeatureCollection, MultiPolygon, Point, Polygon, Position } from "geojson";
import { useEffect, useRef, useState } from "react";

export type HealthSignal = "green" | "orange" | "red" | "purple";
export type Severity = "light" | "moderate" | "severe";
export type SensorHighlightMode = "all" | "online" | "triggered" | "offline";

export type NeighborhoodProperties = {
  code: string;
  name: string;
  rpa: number;
  microregion: number;
  areaKm2: number;
  priorityScore?: number;
  prioritySeverity?: Severity;
};

export type NeighborhoodCollection = FeatureCollection<Polygon | MultiPolygon, NeighborhoodProperties>;

export type SensorNode = {
  id: string;
  neighborhoodCode: string;
  neighborhoodName: string;
  coordinates: [number, number];
  type: "obstruction" | "sewage" | "water-level";
  signal: HealthSignal;
  severity: Severity;
  connectivity: "online" | "attention" | "offline";
  reading: number;
  unit: string;
  battery: number;
  lastSeen: string;
};

type SensorMapProps = {
  collection: NeighborhoodCollection;
  sensors: SensorNode[];
  selectedCode: string;
  selectedSensorId: string | null;
  sensorHighlightMode: SensorHighlightMode;
  highlightedRpa: number | null;
  theme: "dark" | "light";
  onSelect: (code: string) => void;
  onSensorSelect: (sensorId: string) => void;
};

const severityColorExpression: ExpressionSpecification = [
  "match",
  ["get", "prioritySeverity"],
  "severe", "#DC2626",
  "moderate", "#F59E0B",
  "#22C55E",
];

const sensorColorExpression: ExpressionSpecification = [
  "match",
  ["get", "severity"],
  "severe", "#DC2626",
  "moderate", "#F59E0B",
  "#22C55E",
];

function sensorHighlightExpression(mode: SensorHighlightMode): ExpressionSpecification {
  if (mode === "online") return ["!=", ["get", "connectivity"], "offline"];
  if (mode === "triggered") return ["match", ["get", "signal"], ["orange", "red", "purple"], true, false];
  if (mode === "offline") return ["==", ["get", "connectivity"], "offline"];
  return ["==", 1, 1];
}

function sensorHaloOpacityExpression(mode: SensorHighlightMode): number | ExpressionSpecification {
  if (mode === "all") return .16;
  return ["case", sensorHighlightExpression(mode), .38, .035];
}

function sensorRadiusExpression(mode: SensorHighlightMode): ExpressionSpecification {
  const base: ExpressionSpecification = ["interpolate", ["linear"], ["zoom"], 10, 3.7, 15, 7];
  if (mode === "all") return base;
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    10,
    ["case", sensorHighlightExpression(mode), 5.2, 2.4],
    15,
    ["case", sensorHighlightExpression(mode), 9.2, 4.2],
  ];
}

function sensorOpacityExpression(mode: SensorHighlightMode): ExpressionSpecification {
  if (mode === "all") return ["case", ["==", ["get", "connectivity"], "offline"], .35, 1];
  return ["case", sensorHighlightExpression(mode), .96, .14];
}

function sensorStrokeColorExpression(mode: SensorHighlightMode, selectedSensorId: string | null): ExpressionSpecification {
  if (mode === "all") {
    return ["case", ["==", ["get", "id"], selectedSensorId ?? ""], "#FFFFFF", "rgba(255,255,255,.82)"];
  }
  return ["case", ["==", ["get", "id"], selectedSensorId ?? ""], "#FFFFFF", sensorHighlightExpression(mode), "#67E8F9", "rgba(255,255,255,.35)"];
}

function sensorStrokeWidthExpression(mode: SensorHighlightMode, selectedSensorId: string | null): ExpressionSpecification {
  if (mode === "all") return ["case", ["==", ["get", "id"], selectedSensorId ?? ""], 3, 1.3];
  return ["case", ["==", ["get", "id"], selectedSensorId ?? ""], 3.2, sensorHighlightExpression(mode), 2.1, .9];
}

const mapStyle: StyleSpecification = {
  version: 8,
  glyphs: "https://fonts.openmaptiles.org/{fontstack}/{range}.pbf",
  sources: {
    basemap: {
      type: "raster",
      tiles: [
        "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
        "https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
        "https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
      ],
      tileSize: 256,
      attribution: "&copy; OpenStreetMap contributors &copy; CARTO",
    },
    "light-basemap": {
      type: "raster",
      tiles: [
        "https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png",
        "https://b.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png",
        "https://c.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png",
      ],
      tileSize: 256,
      attribution: "&copy; OpenStreetMap contributors &copy; CARTO",
    },
  },
  layers: [
    { id: "background", type: "background", paint: { "background-color": "#07111D" } },
    { id: "basemap", type: "raster", source: "basemap", paint: { "raster-opacity": 0.88, "raster-saturation": -0.4, "raster-contrast": 0.2 } },
    { id: "light-basemap", type: "raster", source: "light-basemap", paint: { "raster-opacity": 0 } },
  ],
};

const recifeBounds: [[number, number], [number, number]] = [
  [-35.0168358303, -8.1553251594],
  [-34.8575593755, -7.9289950664],
];

const recifeMaxBounds: [[number, number], [number, number]] = [
  [recifeBounds[0][0] - 0.065, recifeBounds[0][1] - 0.055],
  [recifeBounds[1][0] + 0.065, recifeBounds[1][1] + 0.055],
];

function geometryPositions(feature: Feature<Polygon | MultiPolygon>) {
  const positions: Position[] = [];
  if (feature.geometry.type === "Polygon") {
    for (const ring of feature.geometry.coordinates) positions.push(...ring);
  } else {
    for (const polygon of feature.geometry.coordinates) {
      for (const ring of polygon) positions.push(...ring);
    }
  }
  return positions;
}

export function featureBounds(feature: Feature<Polygon | MultiPolygon>) {
  const positions = geometryPositions(feature);
  if (!positions.length) return recifeBounds;
  let west = positions[0][0];
  let east = positions[0][0];
  let south = positions[0][1];
  let north = positions[0][1];
  for (const position of positions) {
    west = Math.min(west, position[0]);
    east = Math.max(east, position[0]);
    south = Math.min(south, position[1]);
    north = Math.max(north, position[1]);
  }
  return [[west, south], [east, north]] as [[number, number], [number, number]];
}

export function featureCenter(feature: Feature<Polygon | MultiPolygon>) {
  const bounds = featureBounds(feature);
  return [(bounds[0][0] + bounds[1][0]) / 2, (bounds[0][1] + bounds[1][1]) / 2] as [number, number];
}

function sensorsGeoJson(sensors: SensorNode[]): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: sensors.map((sensor) => ({
      type: "Feature",
      id: sensor.id,
      properties: { ...sensor },
      geometry: { type: "Point", coordinates: sensor.coordinates },
    })),
  };
}

function cameraDuration(milliseconds: number) {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : milliseconds;
}

function fillOpacity(highlightedRpa: number | null): ExpressionSpecification {
  const base: number | ExpressionSpecification = highlightedRpa === null
    ? 0.38
    : ["case", ["==", ["to-number", ["get", "rpa"]], highlightedRpa], 0.56, 0.08];
  return ["case", ["boolean", ["feature-state", "hover"], false], 0.68, base];
}

function borderOpacity(highlightedRpa: number | null): number | ExpressionSpecification {
  if (highlightedRpa === null) return 0.76;
  return ["case", ["==", ["to-number", ["get", "rpa"]], highlightedRpa], 1, 0.25];
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" })[character] ?? character);
}

const severityLabels: Record<Severity, string> = {
  light: "Leve",
  moderate: "Moderada",
  severe: "Grave",
};

export default function InteractiveMap({
  collection,
  sensors,
  selectedCode,
  selectedSensorId,
  sensorHighlightMode,
  highlightedRpa,
  theme,
  onSelect,
  onSensorSelect,
}: SensorMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const popupRef = useRef<MapLibrePopup | null>(null);
  const collectionRef = useRef(collection);
  const sensorsRef = useRef(sensors);
  const selectedCodeRef = useRef(selectedCode);
  const selectedSensorRef = useRef(selectedSensorId);
  const sensorHighlightModeRef = useRef(sensorHighlightMode);
  const highlightedRpaRef = useRef(highlightedRpa);
  const onSelectRef = useRef(onSelect);
  const onSensorSelectRef = useRef(onSensorSelect);
  const [ready, setReady] = useState(false);

  useEffect(() => { collectionRef.current = collection; }, [collection]);
  useEffect(() => { sensorsRef.current = sensors; }, [sensors]);
  useEffect(() => { selectedCodeRef.current = selectedCode; }, [selectedCode]);
  useEffect(() => { selectedSensorRef.current = selectedSensorId; }, [selectedSensorId]);
  useEffect(() => { sensorHighlightModeRef.current = sensorHighlightMode; }, [sensorHighlightMode]);
  useEffect(() => { highlightedRpaRef.current = highlightedRpa; }, [highlightedRpa]);
  useEffect(() => { onSelectRef.current = onSelect; }, [onSelect]);
  useEffect(() => { onSensorSelectRef.current = onSensorSelect; }, [onSensorSelect]);

  useEffect(() => {
    let disposed = false;
    let resizeObserver: ResizeObserver | null = null;

    void import("maplibre-gl").then(({ Map, Popup }) => {
      if (disposed || !containerRef.current || mapRef.current) return;
      const map = new Map({
        container: containerRef.current,
        style: mapStyle,
        center: [-34.936, -8.052],
        zoom: 11.1,
        minZoom: 9.5,
        maxZoom: 18,
        maxBounds: recifeMaxBounds,
        renderWorldCopies: false,
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
      });
      map.touchZoomRotate.disableRotation();
      const popup = new Popup({ closeButton: false, closeOnClick: false, offset: 12 });
      mapRef.current = map;
      popupRef.current = popup;

      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(() => map.resize());
        resizeObserver.observe(containerRef.current);
      }

      map.on("load", () => {
        if (disposed) return;
        map.addSource("neighborhoods", { type: "geojson", data: collectionRef.current, promoteId: "code" });
        map.addSource("sensors", { type: "geojson", data: sensorsGeoJson(sensorsRef.current), promoteId: "id" });

        map.addLayer({
          id: "neighborhood-health-fill",
          type: "fill",
          source: "neighborhoods",
          paint: { "fill-color": severityColorExpression, "fill-opacity": fillOpacity(highlightedRpaRef.current), "fill-antialias": true },
        });
        map.addLayer({
          id: "neighborhood-borders",
          type: "line",
          source: "neighborhoods",
          paint: { "line-color": "rgba(226,245,255,.86)", "line-width": ["interpolate", ["linear"], ["zoom"], 9.5, .65, 13, 1.3, 16, 2], "line-opacity": borderOpacity(highlightedRpaRef.current) },
        });
        map.addLayer({
          id: "neighborhood-selected-fill",
          type: "fill",
          source: "neighborhoods",
          filter: ["==", ["to-string", ["get", "code"]], String(selectedCodeRef.current)],
          paint: { "fill-color": severityColorExpression, "fill-opacity": .34 },
        });
        map.addLayer({
          id: "neighborhood-selected-line",
          type: "line",
          source: "neighborhoods",
          filter: ["==", ["to-string", ["get", "code"]], String(selectedCodeRef.current)],
          paint: { "line-color": "#FFFFFF", "line-width": 2.8, "line-opacity": 1 },
        });
        map.addLayer({
          id: "neighborhood-labels",
          type: "symbol",
          source: "neighborhoods",
          minzoom: 10.5,
          layout: { "text-field": ["coalesce", ["get", "name"], ""], "text-font": ["Open Sans Regular"], "text-size": ["interpolate", ["linear"], ["zoom"], 10.5, 8, 14, 11], "text-max-width": 9, "text-allow-overlap": false },
          paint: { "text-color": "#EAF8FF", "text-halo-color": "rgba(4,13,24,.96)", "text-halo-width": 1.4 },
        });
        map.addLayer({
          id: "sensor-halo",
          type: "circle",
          source: "sensors",
          paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 8, 15, 15], "circle-color": sensorColorExpression, "circle-opacity": sensorHaloOpacityExpression(sensorHighlightModeRef.current), "circle-blur": .25 },
        });
        map.addLayer({
          id: "sensor-markers",
          type: "circle",
          source: "sensors",
          paint: {
            "circle-radius": sensorRadiusExpression(sensorHighlightModeRef.current),
            "circle-color": sensorColorExpression,
            "circle-opacity": sensorOpacityExpression(sensorHighlightModeRef.current),
            "circle-stroke-color": sensorStrokeColorExpression(sensorHighlightModeRef.current, selectedSensorRef.current),
            "circle-stroke-width": sensorStrokeWidthExpression(sensorHighlightModeRef.current, selectedSensorRef.current),
          },
        });

        let hoveredId: string | number | null = null;
        map.on("mousemove", "neighborhood-health-fill", (event) => {
          const feature = event.features?.[0];
          const featureId = feature?.id ?? feature?.properties?.code;
          if (hoveredId !== null && hoveredId !== featureId) map.setFeatureState({ source: "neighborhoods", id: hoveredId }, { hover: false });
          if (typeof featureId === "string" || typeof featureId === "number") {
            hoveredId = featureId;
            map.setFeatureState({ source: "neighborhoods", id: featureId }, { hover: true });
          }
          map.getCanvas().style.cursor = "pointer";
          const properties = feature?.properties as NeighborhoodProperties | undefined;
          if (!properties) return;
          const severity = (properties.prioritySeverity ?? "light") as Severity;
          popup.setLngLat(event.lngLat).setHTML(`<strong>${escapeHtml(properties.name)}</strong><span>RPA ${properties.rpa} · Microrregião ${properties.microregion}</span><span>Severidade: <b>${severityLabels[severity]}</b></span><span>Prioridade demonstrativa: <b>${Number(properties.priorityScore ?? 0)}/100</b></span>`).addTo(map);
        });
        map.on("mouseleave", "neighborhood-health-fill", () => {
          if (hoveredId !== null) map.setFeatureState({ source: "neighborhoods", id: hoveredId }, { hover: false });
          hoveredId = null;
          map.getCanvas().style.cursor = "";
          popup.remove();
        });
        map.on("click", "neighborhood-health-fill", (event) => {
          const code = event.features?.[0]?.properties?.code;
          if (code !== undefined) onSelectRef.current(String(code));
        });
        map.on("mousemove", "sensor-markers", (event) => {
          map.getCanvas().style.cursor = "pointer";
          const sensor = event.features?.[0]?.properties as SensorNode | undefined;
          if (!sensor) return;
          popup.setLngLat(event.lngLat).setHTML(`<strong>${escapeHtml(sensor.id)}</strong><span>${escapeHtml(sensor.neighborhoodName)} · ${escapeHtml(sensor.type)}</span><span>Leitura: <b>${sensor.reading} ${escapeHtml(sensor.unit)}</b></span><span>Severidade: <b>${severityLabels[sensor.severity as Severity]}</b> · ${escapeHtml(sensor.connectivity)}</span>`).addTo(map);
        });
        map.on("mouseleave", "sensor-markers", () => { map.getCanvas().style.cursor = ""; popup.remove(); });
        map.on("click", "sensor-markers", (event) => {
          const id = event.features?.[0]?.properties?.id;
          if (id !== undefined) onSensorSelectRef.current(String(id));
        });

        map.fitBounds(recifeBounds, { padding: 32, maxZoom: 12, duration: 0 });
        setReady(true);
      });
    });

    return () => {
      disposed = true;
      resizeObserver?.disconnect();
      popupRef.current?.remove();
      mapRef.current?.remove();
      popupRef.current = null;
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const source = mapRef.current?.getSource("neighborhoods") as GeoJSONSource | undefined;
    source?.setData(collection);
  }, [collection]);

  useEffect(() => {
    const source = mapRef.current?.getSource("sensors") as GeoJSONSource | undefined;
    source?.setData(sensorsGeoJson(sensors));
  }, [sensors]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    map.setPaintProperty("neighborhood-health-fill", "fill-opacity", fillOpacity(highlightedRpa));
    map.setPaintProperty("neighborhood-borders", "line-opacity", borderOpacity(highlightedRpa));
  }, [highlightedRpa, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    for (const layerId of ["neighborhood-selected-fill", "neighborhood-selected-line"]) {
      map.setFilter(layerId, ["==", ["to-string", ["get", "code"]], String(selectedCode)]);
    }
    const feature = collection.features.find((item) => String(item.properties.code) === String(selectedCode));
    if (feature) map.fitBounds(featureBounds(feature), { padding: 76, maxZoom: 14.8, duration: cameraDuration(650) });
  }, [collection, ready, selectedCode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    map.setPaintProperty("sensor-halo", "circle-opacity", sensorHaloOpacityExpression(sensorHighlightMode));
    map.setPaintProperty("sensor-markers", "circle-radius", sensorRadiusExpression(sensorHighlightMode));
    map.setPaintProperty("sensor-markers", "circle-opacity", sensorOpacityExpression(sensorHighlightMode));
    map.setPaintProperty("sensor-markers", "circle-stroke-color", sensorStrokeColorExpression(sensorHighlightMode, selectedSensorId));
    map.setPaintProperty("sensor-markers", "circle-stroke-width", sensorStrokeWidthExpression(sensorHighlightMode, selectedSensorId));
  }, [ready, selectedSensorId, sensorHighlightMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const light = theme === "light";
    map.setPaintProperty("background", "background-color", light ? "#DDE8EC" : "#07111D");
    map.setPaintProperty("basemap", "raster-opacity", light ? 0 : 0.88);
    map.setPaintProperty("light-basemap", "raster-opacity", light ? 0.96 : 0);
    map.setPaintProperty("neighborhood-borders", "line-color", light ? "rgba(24,54,66,.78)" : "rgba(226,245,255,.86)");
    map.setPaintProperty("neighborhood-labels", "text-color", light ? "#17313C" : "#EAF8FF");
    map.setPaintProperty("neighborhood-labels", "text-halo-color", light ? "rgba(245,249,250,.95)" : "rgba(4,13,24,.96)");
    map.setPaintProperty("neighborhood-selected-line", "line-color", light ? "#102A35" : "#FFFFFF");
  }, [ready, theme]);

  function showOverview() {
    mapRef.current?.fitBounds(recifeBounds, { padding: 32, maxZoom: 12, duration: cameraDuration(500) });
  }

  return (
    <div className="interactive-map" data-testid="sensor-map" aria-busy={!ready} aria-label="Mapa da rede de sensores dos bairros do Recife">
      <div ref={containerRef} className="map-canvas" />
      <div className="map-controls" aria-label="Controles do mapa">
        <button type="button" onClick={() => mapRef.current?.zoomIn({ duration: cameraDuration(260) })} aria-label="Aumentar zoom" title="Aumentar zoom" disabled={!ready}><Plus size={17} /></button>
        <button type="button" onClick={() => mapRef.current?.zoomOut({ duration: cameraDuration(260) })} aria-label="Diminuir zoom" title="Diminuir zoom" disabled={!ready}><Minus size={17} /></button>
        <button type="button" onClick={showOverview} aria-label="Ver toda a rede" title="Ver toda a rede" disabled={!ready}><ScanLine size={17} /></button>
      </div>
      {!ready && <div className="map-loading">Carregando rede de sensores...</div>}
    </div>
  );
}
