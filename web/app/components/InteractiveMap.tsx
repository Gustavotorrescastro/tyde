"use client";

import { Minus, Plus, ScanLine } from "lucide-react";
import type {
  ExpressionSpecification,
  GeoJSONSource,
  Map as MapLibreMap,
  Popup as MapLibrePopup,
  StyleSpecification,
} from "maplibre-gl";
import type { Feature, FeatureCollection, MultiPolygon, Polygon, Position } from "geojson";
import { useEffect, useRef, useState } from "react";
import type { CoverageBand } from "../../lib/neighborhood-context";

export type NeighborhoodProperties = {
  code: string;
  name: string;
  rpa: number;
  microregion: number;
  areaKm2: number;
  sanitationIndex: number;
  rainfall24hMm: number;
  tideHeightMeters: number;
  epidemiologyRecords: number;
  epidemiologyPeriod: string;
  coverageBand: CoverageBand;
};

export type NeighborhoodCollection = FeatureCollection<Polygon | MultiPolygon, NeighborhoodProperties>;

type ContextMapProps = {
  collection: NeighborhoodCollection;
  selectedCode: string;
  theme: "dark" | "light";
  onSelect: (code: string) => void;
};

const coverageColorExpression: ExpressionSpecification = [
  "match",
  ["get", "coverageBand"],
  "high", "#0E9F6E",
  "intermediate", "#D97706",
  "#B91C1C",
];

const mapStyle: StyleSpecification = {
  version: 8,
  glyphs: "https://fonts.openmaptiles.org/{fontstack}/{range}.pbf",
  sources: {
    basemap: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "&copy; OpenStreetMap contributors",
    },
  },
  layers: [
    { id: "background", type: "background", paint: { "background-color": "#07111D" } },
    { id: "basemap", type: "raster", source: "basemap", paint: { "raster-opacity": 0.88, "raster-saturation": -0.65, "raster-contrast": 0.2, "raster-brightness-min": 0.04, "raster-brightness-max": 0.52 } },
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

function cameraDuration(milliseconds: number) {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : milliseconds;
}

const contextFillOpacity: ExpressionSpecification = [
  "case",
  ["boolean", ["feature-state", "hover"], false],
  0.7,
  0.43,
];

function escapeHtml(value: string) {
  return value.replace(/[&<>"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" })[character] ?? character);
}

function formatNumber(value: number, digits = 1) {
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export default function InteractiveMap({ collection, selectedCode, theme, onSelect }: ContextMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const popupRef = useRef<MapLibrePopup | null>(null);
  const collectionRef = useRef(collection);
  const selectedCodeRef = useRef(selectedCode);
  const onSelectRef = useRef(onSelect);
  const [ready, setReady] = useState(false);

  useEffect(() => { collectionRef.current = collection; }, [collection]);
  useEffect(() => { selectedCodeRef.current = selectedCode; }, [selectedCode]);
  useEffect(() => { onSelectRef.current = onSelect; }, [onSelect]);

  useEffect(() => {
    let disposed = false;
    let resizeObserver: ResizeObserver | null = null;
    let resizeFrame: number | null = null;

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
        const scheduleResize = () => {
          if (resizeFrame !== null) return;
          resizeFrame = window.requestAnimationFrame(() => {
            resizeFrame = null;
            if (!disposed) map.resize();
          });
        };
        resizeObserver = new ResizeObserver(scheduleResize);
        resizeObserver.observe(containerRef.current);
      }

      map.once("style.load", () => {
        if (disposed) return;
        map.addSource("neighborhoods", { type: "geojson", data: collectionRef.current, promoteId: "code" });
        map.addLayer({
          id: "neighborhood-context-fill",
          type: "fill",
          source: "neighborhoods",
          paint: { "fill-color": coverageColorExpression, "fill-opacity": contextFillOpacity, "fill-antialias": true },
        });
        map.addLayer({
          id: "neighborhood-borders",
          type: "line",
          source: "neighborhoods",
          paint: { "line-color": "rgba(226,245,255,.86)", "line-width": ["interpolate", ["linear"], ["zoom"], 9.5, .65, 13, 1.3, 16, 2], "line-opacity": .8 },
        });
        map.addLayer({
          id: "neighborhood-selected-fill",
          type: "fill",
          source: "neighborhoods",
          filter: ["==", ["to-string", ["get", "code"]], String(selectedCodeRef.current)],
          paint: { "fill-color": coverageColorExpression, "fill-opacity": .74 },
        });
        map.addLayer({
          id: "neighborhood-selected-line",
          type: "line",
          source: "neighborhoods",
          filter: ["==", ["to-string", ["get", "code"]], String(selectedCodeRef.current)],
          paint: { "line-color": "#FFFFFF", "line-width": 3, "line-opacity": 1 },
        });
        map.addLayer({
          id: "neighborhood-labels",
          type: "symbol",
          source: "neighborhoods",
          minzoom: 10.5,
          layout: { "text-field": ["coalesce", ["get", "name"], ""], "text-font": ["Open Sans Regular"], "text-size": ["interpolate", ["linear"], ["zoom"], 10.5, 8, 14, 11], "text-max-width": 9, "text-allow-overlap": false },
          paint: { "text-color": "#EAF8FF", "text-halo-color": "rgba(4,13,24,.96)", "text-halo-width": 1.4 },
        });

        let hoveredId: string | number | null = null;
        map.on("mousemove", "neighborhood-context-fill", (event) => {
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
          popup.setLngLat(event.lngLat).setHTML([
            `<strong>${escapeHtml(properties.name)}</strong>`,
            `<span>Saneamento básico: <b>${formatNumber(Number(properties.sanitationIndex))}%</b></span>`,
            `<span>Chuva acumulada (24 h): <b>${formatNumber(Number(properties.rainfall24hMm))} mm</b></span>`,
            `<span>Maré — Porto do Recife: <b>${formatNumber(Number(properties.tideHeightMeters), 2)} m</b></span>`,
            `<span>Histórico epidemiológico (${escapeHtml(properties.epidemiologyPeriod)}): <b>${Number(properties.epidemiologyRecords).toLocaleString("pt-BR")} registros</b></span>`,
          ].join("")).addTo(map);
        });
        map.on("mouseleave", "neighborhood-context-fill", () => {
          if (hoveredId !== null) map.setFeatureState({ source: "neighborhoods", id: hoveredId }, { hover: false });
          hoveredId = null;
          map.getCanvas().style.cursor = "";
          popup.remove();
        });
        map.on("click", "neighborhood-context-fill", (event) => {
          const code = event.features?.[0]?.properties?.code;
          if (code !== undefined) onSelectRef.current(String(code));
        });

        map.fitBounds(recifeBounds, { padding: 32, maxZoom: 12, duration: 0 });
        setReady(true);
      });
    });

    return () => {
      disposed = true;
      resizeObserver?.disconnect();
      if (resizeFrame !== null) window.cancelAnimationFrame(resizeFrame);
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
    const light = theme === "light";
    map.setPaintProperty("background", "background-color", light ? "#DDE8EC" : "#07111D");
    map.setPaintProperty("basemap", "raster-opacity", light ? 0.96 : 0.88);
    map.setPaintProperty("basemap", "raster-saturation", light ? -0.35 : -0.65);
    map.setPaintProperty("basemap", "raster-contrast", light ? 0.08 : 0.2);
    map.setPaintProperty("basemap", "raster-brightness-min", light ? 0.5 : 0.04);
    map.setPaintProperty("basemap", "raster-brightness-max", light ? 0.96 : 0.52);
    map.setPaintProperty("neighborhood-borders", "line-color", light ? "rgba(24,54,66,.78)" : "rgba(226,245,255,.86)");
    map.setPaintProperty("neighborhood-labels", "text-color", light ? "#17313C" : "#EAF8FF");
    map.setPaintProperty("neighborhood-labels", "text-halo-color", light ? "rgba(245,249,250,.95)" : "rgba(4,13,24,.96)");
    map.setPaintProperty("neighborhood-selected-line", "line-color", light ? "#102A35" : "#FFFFFF");
  }, [ready, theme]);

  function showOverview() {
    mapRef.current?.fitBounds(recifeBounds, { padding: 32, maxZoom: 12, duration: cameraDuration(500) });
  }

  return (
    <div className="interactive-map" data-testid="neighborhood-context-map" aria-busy={!ready} aria-label="Mapa dos indicadores padronizados dos bairros do Recife">
      <div ref={containerRef} className="map-canvas" />
      <div className="map-controls" aria-label="Controles do mapa">
        <button type="button" onClick={() => mapRef.current?.zoomIn({ duration: cameraDuration(260) })} aria-label="Aumentar zoom" title="Aumentar zoom" disabled={!ready}><Plus size={17} /></button>
        <button type="button" onClick={() => mapRef.current?.zoomOut({ duration: cameraDuration(260) })} aria-label="Diminuir zoom" title="Diminuir zoom" disabled={!ready}><Minus size={17} /></button>
        <button type="button" onClick={showOverview} aria-label="Ver todos os bairros" title="Ver todos os bairros" disabled={!ready}><ScanLine size={17} /></button>
      </div>
      {!ready && <div className="map-loading">Carregando indicadores territoriais...</div>}
    </div>
  );
}
