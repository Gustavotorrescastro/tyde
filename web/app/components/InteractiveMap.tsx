"use client";

import { AlertTriangle, Check, Eye, EyeOff, Minus, Plus, RefreshCw, ScanLine, Tags, X } from "lucide-react";
import type {
  ExpressionSpecification,
  GeoJSONSource,
  Map as MapLibreMap,
  Popup as MapLibrePopup,
  StyleSpecification,
} from "maplibre-gl";
import type { Feature, FeatureCollection, MultiPolygon, Polygon, Position } from "geojson";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import type { CoverageBand } from "../../lib/neighborhood-context";

export type NeighborhoodProperties = {
  code: string;
  name: string;
  rpa: number;
  microregion: number;
  areaKm2: number;
  neighborhoodCodes?: string[];
  sanitationIndex: number;
  rainfall24hMm: number;
  tideHeightMeters: number;
  epidemiologyRecords: number;
  epidemiologyPeriod: string;
  coverageBand: CoverageBand;
  priorityBand?: SignalBand;
  rainfallBand?: SignalBand;
  epidemiologyBand?: SignalBand;
  occurrenceBand?: SignalBand | "none" | "unknown";
  occurrenceCount?: number;
};

export type NeighborhoodCollection = FeatureCollection<Polygon | MultiPolygon, NeighborhoodProperties>;

export type MapIndicatorMode = "priority" | "sanitation" | "rainfall" | "epidemiology" | "tide" | "occurrences";
export type MapLabelMode = "all" | "hover" | "none";
type SignalBand = "critical" | "watch" | "stable";

type ContextMapProps = {
  collection: NeighborhoodCollection;
  selectedCode: string | null;
  theme: "dark" | "light";
  onSelect: (code: string) => void;
  onClearSelection: () => void;
  mode?: MapIndicatorMode;
  tideBand?: SignalBand;
  tideHeightMeters?: number | null;
  overlay?: ReactNode;
  visibilityOptions?: ReactNode;
  territoryPlural?: string;
  focusFeature?: Feature<Polygon | MultiPolygon> | null;
};

const coverageColorExpression: ExpressionSpecification = [
  "match",
  ["get", "coverageBand"],
  "high", "#05953f",
  "intermediate", "#e0a207",
  "#e01f26",
];

function colorExpressionFor(mode: MapIndicatorMode, tideBand: SignalBand): ExpressionSpecification | string {
  if (mode === "occurrences") return ["match", ["get", "occurrenceBand"], "critical", "#e01f26", "watch", "#e0a207", "none", "#aab5ae", "#d7ded9"];
  if (mode === "tide") {
    if (tideBand === "critical") return "#0057b8";
    if (tideBand === "watch") return "#008af4";
    return "#72c7ff";
  }
  if (mode === "sanitation") return coverageColorExpression;
  const property = mode === "priority" ? "priorityBand" : mode === "rainfall" ? "rainfallBand" : "epidemiologyBand";
  return ["match", ["get", property], "critical", "#e01f26", "watch", "#e0a207", "#05953f"];
}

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
    { id: "background", type: "background", paint: { "background-color": "#000000" } },
    { id: "basemap", type: "raster", source: "basemap", paint: { "raster-opacity": 0.88, "raster-saturation": -0.65, "raster-contrast": 0.2, "raster-brightness-min": 0.04, "raster-brightness-max": 0.52 } },
  ],
};

const recifeBounds: [[number, number], [number, number]] = [
  [-35.0168358303, -8.1553251594],
  [-34.8575593755, -7.9289950664],
];

const regionalMaxBounds: [[number, number], [number, number]] = [
  [-47, -18],
  [-22, 2],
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

function cameraPadding(container: HTMLDivElement | null, mode: ContextMapProps["mode"], padding: number) {
  if (mode !== "occurrences" || !container || container.clientWidth <= 980) return padding;
  return { top: padding, bottom: padding, left: padding, right: Math.min(470, container.clientWidth * 0.42) };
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

export default function InteractiveMap({ collection, selectedCode, theme, onSelect, onClearSelection, mode = "sanitation", tideBand = "stable", tideHeightMeters = null, overlay, visibilityOptions, territoryPlural = "bairros", focusFeature = null }: ContextMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const popupRef = useRef<MapLibrePopup | null>(null);
  const collectionRef = useRef(collection);
  const selectedCodeRef = useRef(selectedCode);
  const onSelectRef = useRef(onSelect);
  const onClearSelectionRef = useRef(onClearSelection);
  const tideHeightMetersRef = useRef(tideHeightMeters);
  const modeRef = useRef(mode);
  const tideBandRef = useRef(tideBand);
  const labelModeRef = useRef<MapLabelMode>("all");
  const hoveredCodeRef = useRef<string | number | null>(null);
  const [ready, setReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [basemapWarning, setBasemapWarning] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const visibilityTriggerRef = useRef<HTMLButtonElement>(null);
  const [labelMode, setLabelMode] = useState<MapLabelMode>("all");
  const [showBasemap, setShowBasemap] = useState(true);
  const [showBoundaries, setShowBoundaries] = useState(true);

  useEffect(() => { collectionRef.current = collection; }, [collection]);
  useEffect(() => { selectedCodeRef.current = selectedCode; }, [selectedCode]);
  useEffect(() => { onSelectRef.current = onSelect; }, [onSelect]);
  useEffect(() => { onClearSelectionRef.current = onClearSelection; }, [onClearSelection]);
  useEffect(() => { tideHeightMetersRef.current = tideHeightMeters; }, [tideHeightMeters]);
  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { tideBandRef.current = tideBand; }, [tideBand]);
  useEffect(() => { labelModeRef.current = labelMode; }, [labelMode]);

  useEffect(() => {
    let disposed = false;
    let resizeObserver: ResizeObserver | null = null;
    let loadTimeout: number | null = null;

    const fail = (message: string) => {
      if (disposed) return;
      if (loadTimeout !== null) window.clearTimeout(loadTimeout);
      setReady(false);
      setMapError(message);
    };

    loadTimeout = window.setTimeout(() => {
      fail("O mapa demorou mais do que o esperado para iniciar.");
    }, 10_000);

    void import("maplibre-gl").then(({ Map, Popup, setWorkerUrl }) => {
      if (disposed || !containerRef.current || mapRef.current) return;
      setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());
      let map: MapLibreMap;
      try {
        map = new Map({
          container: containerRef.current,
          style: mapStyle,
          center: [-34.936, -8.052],
          zoom: 11.1,
          minZoom: 6.5,
          maxZoom: 18,
          maxBounds: regionalMaxBounds,
          renderWorldCopies: false,
          trackResize: false,
          attributionControl: { compact: true },
          dragRotate: false,
          pitchWithRotate: false,
        });
      } catch {
        fail("O navegador não conseguiu iniciar a visualização geográfica.");
        return;
      }
      map.touchZoomRotate.disableRotation();
      const popup = new Popup({ closeButton: false, closeOnClick: false, offset: 16, maxWidth: "min(340px, calc(100vw - 32px))" });
      mapRef.current = map;
      popupRef.current = popup;

      map.on("error", (event) => {
        if (disposed) return;
        const sourceId = "sourceId" in event && typeof event.sourceId === "string" ? event.sourceId : "";
        if (sourceId === "basemap" || String(event.error?.message ?? "").toLowerCase().includes("tile")) {
          setBasemapWarning(true);
        }
      });

      if (typeof ResizeObserver !== "undefined") {
        const container = containerRef.current;
        let width = container.clientWidth;
        let height = container.clientHeight;
        resizeObserver = new ResizeObserver(() => {
          const nextWidth = container.clientWidth;
          const nextHeight = container.clientHeight;
          if (disposed || !nextWidth || !nextHeight || (width === nextWidth && height === nextHeight)) return;
          width = nextWidth;
          height = nextHeight;
          // Resizing clears the drawing buffer; repaint before the browser composites it.
          map.resize().redraw();
        });
        resizeObserver.observe(container);
      }

      map.once("style.load", () => {
        if (disposed) return;
        if (loadTimeout !== null) window.clearTimeout(loadTimeout);
        setMapError(null);
        map.addSource("neighborhoods", { type: "geojson", data: collectionRef.current, promoteId: "code" });
        map.addLayer({
          id: "neighborhood-context-fill",
          type: "fill",
          source: "neighborhoods",
          paint: { "fill-color": colorExpressionFor(modeRef.current, tideBandRef.current), "fill-opacity": contextFillOpacity, "fill-antialias": true },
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
          filter: ["==", ["to-string", ["get", "code"]], selectedCodeRef.current ?? "__no_selection__"],
          paint: { "fill-color": colorExpressionFor(modeRef.current, tideBandRef.current), "fill-opacity": .74 },
        });
        map.addLayer({
          id: "neighborhood-selected-line",
          type: "line",
          source: "neighborhoods",
          filter: ["==", ["to-string", ["get", "code"]], selectedCodeRef.current ?? "__no_selection__"],
          paint: { "line-color": "#e0a207", "line-width": 3, "line-opacity": 1 },
        });
        map.addLayer({
          id: "neighborhood-labels",
          type: "symbol",
          source: "neighborhoods",
          minzoom: 10.5,
          layout: { "text-field": ["coalesce", ["get", "name"], ""], "text-font": ["Open Sans Regular"], "text-size": ["interpolate", ["linear"], ["zoom"], 10.5, 11, 14, 14], "text-max-width": 12, "text-allow-overlap": false },
          paint: { "text-color": "#EAF8FF", "text-halo-color": "rgba(4,13,24,.96)", "text-halo-width": 1.4 },
        });

        map.on("mousemove", "neighborhood-context-fill", (event) => {
          const feature = event.features?.[0];
          const featureId = feature?.id ?? feature?.properties?.code;
          if (hoveredCodeRef.current !== null && hoveredCodeRef.current !== featureId) map.setFeatureState({ source: "neighborhoods", id: hoveredCodeRef.current }, { hover: false });
          if (typeof featureId === "string" || typeof featureId === "number") {
            hoveredCodeRef.current = featureId;
            map.setFeatureState({ source: "neighborhoods", id: featureId }, { hover: true });
            if (labelModeRef.current === "hover") map.setFilter("neighborhood-labels", ["==", ["to-string", ["get", "code"]], String(featureId)]);
          }
          map.getCanvas().style.cursor = "pointer";
          const properties = feature?.properties as NeighborhoodProperties | undefined;
          if (!properties) return;
          popup.setLngLat(event.lngLat).setHTML([
            `<strong>${escapeHtml(properties.name)}</strong>`,
            ...(modeRef.current === "occurrences" ? [`<span>Atendimentos no filtro: <b>${properties.occurrenceCount === undefined ? "sem dados" : Number(properties.occurrenceCount).toLocaleString("pt-BR")}</b></span>`] : []),
            `<span>Saneamento básico: <b>${formatNumber(Number(properties.sanitationIndex))}%</b></span>`,
            `<span>Chuva acumulada (24 h): <b>${formatNumber(Number(properties.rainfall24hMm))} mm</b></span>`,
            `<span>Maré — Porto do Recife: <b>${formatNumber(tideHeightMetersRef.current ?? Number(properties.tideHeightMeters), 2)} m</b></span>`,
            `<span>Histórico epidemiológico (${escapeHtml(properties.epidemiologyPeriod)}): <b>${Number(properties.epidemiologyRecords).toLocaleString("pt-BR")} registros</b></span>`,
          ].join("")).addTo(map);
        });
        map.on("mouseleave", "neighborhood-context-fill", () => {
          if (hoveredCodeRef.current !== null) map.setFeatureState({ source: "neighborhoods", id: hoveredCodeRef.current }, { hover: false });
          hoveredCodeRef.current = null;
          if (labelModeRef.current === "hover") map.setFilter("neighborhood-labels", ["==", ["to-string", ["get", "code"]], "__hover_none__"]);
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
    }).catch(() => {
      fail("Não foi possível carregar o motor do mapa.");
    });

    return () => {
      disposed = true;
      if (loadTimeout !== null) window.clearTimeout(loadTimeout);
      resizeObserver?.disconnect();
      popupRef.current?.remove();
      mapRef.current?.remove();
      popupRef.current = null;
      mapRef.current = null;
    };
  }, [retryKey]);

  useEffect(() => {
    const source = mapRef.current?.getSource("neighborhoods") as GeoJSONSource | undefined;
    source?.setData(collection);
  }, [collection]);

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || selectedCodeRef.current === null) return;
      const target = event.target;
      if (target instanceof Element && target.closest("[role='dialog'], [aria-modal='true'], .v2-provenance-layer, input, textarea, select, [contenteditable='true']")) return;
      event.preventDefault();
      onClearSelectionRef.current();
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const filterValue = selectedCode ?? "__no_selection__";
    for (const layerId of ["neighborhood-selected-fill", "neighborhood-selected-line"]) {
      map.setFilter(layerId, ["==", ["to-string", ["get", "code"]], filterValue]);
    }
    const feature = selectedCode === null
      ? undefined
      : collectionRef.current.features.find((item) => String(item.properties.code) === selectedCode);
    if (feature) map.fitBounds(featureBounds(feature), { padding: cameraPadding(containerRef.current, mode, 76), maxZoom: 14.8, duration: cameraDuration(650) });
    else if (focusFeature) map.fitBounds(featureBounds(focusFeature), { padding: cameraPadding(containerRef.current, mode, 76), maxZoom: 14, duration: cameraDuration(500) });
    else if (selectedCode === null) map.fitBounds(recifeBounds, { padding: 32, maxZoom: 12, duration: cameraDuration(500) });
  }, [ready, selectedCode, focusFeature, mode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const light = theme === "light";
    map.setPaintProperty("background", "background-color", light ? "#F1F1F2" : "#000000");
    map.setPaintProperty("basemap", "raster-opacity", light ? 0.96 : 0.88);
    map.setPaintProperty("basemap", "raster-saturation", light ? -0.35 : -0.65);
    map.setPaintProperty("basemap", "raster-contrast", light ? 0.08 : 0.2);
    map.setPaintProperty("basemap", "raster-brightness-min", light ? 0.5 : 0.04);
    map.setPaintProperty("basemap", "raster-brightness-max", light ? 0.96 : 0.52);
    map.setPaintProperty("neighborhood-borders", "line-color", light ? "rgba(24,54,66,.78)" : "rgba(226,245,255,.86)");
    map.setPaintProperty("neighborhood-labels", "text-color", light ? "#17313C" : "#EAF8FF");
    map.setPaintProperty("neighborhood-labels", "text-halo-color", light ? "rgba(245,249,250,.95)" : "rgba(4,13,24,.96)");
    map.setPaintProperty("neighborhood-selected-line", "line-color", light ? "#2c54a4" : "#e0a207");
  }, [ready, theme]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const expression = colorExpressionFor(mode, tideBand);
    map.setPaintProperty("neighborhood-context-fill", "fill-color", expression);
    map.setPaintProperty("neighborhood-selected-fill", "fill-color", expression);
  }, [mode, ready, tideBand, collection]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    map.setLayoutProperty("basemap", "visibility", showBasemap ? "visible" : "none");
    for (const layerId of ["neighborhood-borders", "neighborhood-selected-line"]) {
      map.setLayoutProperty(layerId, "visibility", showBoundaries ? "visible" : "none");
    }
    if (labelMode === "all") map.setFilter("neighborhood-labels", null);
    if (labelMode === "none") map.setFilter("neighborhood-labels", ["==", ["to-string", ["get", "code"]], "__labels_hidden__"]);
    if (labelMode === "hover") {
      const hovered = hoveredCodeRef.current;
      map.setFilter("neighborhood-labels", ["==", ["to-string", ["get", "code"]], hovered === null ? "__hover_none__" : String(hovered)]);
    }
  }, [labelMode, ready, showBasemap, showBoundaries]);

  function showOverview() {
    mapRef.current?.fitBounds(focusFeature ? featureBounds(focusFeature) : recifeBounds, { padding: cameraPadding(containerRef.current, mode, 32), maxZoom: 12, duration: cameraDuration(500) });
  }

  function closeVisibility() {
    setViewMenuOpen(false);
    visibilityTriggerRef.current?.focus();
  }

  return (
    <div className="interactive-map" data-testid="neighborhood-context-map" aria-busy={!ready && !mapError} aria-label={mode === "occurrences" ? "Mapa de atendimentos por bairro no distrito" : `Mapa dos indicadores padronizados dos ${territoryPlural} do Recife`}>
      <div ref={containerRef} className="map-canvas" />
      <div className="map-controls" aria-label="Controles do mapa">
        <button type="button" onClick={() => mapRef.current?.zoomIn({ duration: cameraDuration(260) })} aria-label="Aumentar zoom" title="Aumentar zoom" disabled={!ready}><Plus size={17} /></button>
        <button type="button" onClick={() => mapRef.current?.zoomOut({ duration: cameraDuration(260) })} aria-label="Diminuir zoom" title="Diminuir zoom" disabled={!ready}><Minus size={17} /></button>
        <button type="button" onClick={showOverview} aria-label={`Ver todos os ${territoryPlural}`} title={`Ver todos os ${territoryPlural}`} disabled={!ready}><ScanLine size={17} /></button>
        <button ref={visibilityTriggerRef} type="button" className={viewMenuOpen ? "active" : ""} onClick={() => setViewMenuOpen((current) => !current)} onKeyDown={(event) => {
          if (viewMenuOpen && event.key === "Escape") { event.stopPropagation(); closeVisibility(); }
        }} aria-label="Configurar visibilidade do mapa" title="Visibilidade do mapa" aria-expanded={viewMenuOpen} aria-controls="map-visibility-menu"><Eye size={17} /></button>
      </div>
      <aside id="map-visibility-menu" className="map-view-popover" aria-label="Visibilidade do mapa" data-testid="map-visibility-menu" hidden={!viewMenuOpen} onKeyDown={(event) => {
        if (event.key === "Escape") { event.stopPropagation(); closeVisibility(); }
      }}>
        <header><span><Eye size={15} /> Visibilidade</span><button type="button" onClick={closeVisibility} aria-label="Fechar opções de visibilidade"><X size={15} /></button></header>
        {visibilityOptions}
        <fieldset>
          <legend>Nomes dos {territoryPlural}</legend>
          {([
            { id: "all", label: "Sempre visíveis", detail: "Exibir todos conforme o zoom" },
            { id: "hover", label: "Somente ao passar", detail: "Revelar o nome sob o cursor" },
            { id: "none", label: "Ocultar nomes", detail: "Deixar apenas os territórios" },
          ] as Array<{ id: MapLabelMode; label: string; detail: string }>).map((option) => <button type="button" key={option.id} className={labelMode === option.id ? "selected" : ""} onClick={() => setLabelMode(option.id)} aria-pressed={labelMode === option.id}><span>{option.id === "none" ? <EyeOff size={14} /> : <Tags size={14} />}</span><span><strong>{option.label}</strong><small>{option.detail}</small></span>{labelMode === option.id ? <Check size={14} /> : null}</button>)}
        </fieldset>
        <div className="map-view-toggles">
          <button type="button" onClick={() => setShowBasemap((current) => !current)} aria-pressed={showBasemap}><span><strong>Mapa-base</strong><small>Ruas e referências urbanas</small></span><i className={showBasemap ? "on" : ""} /></button>
          <button type="button" onClick={() => setShowBoundaries((current) => !current)} aria-pressed={showBoundaries}><span><strong>Limites territoriais</strong><small>Contorno dos {territoryPlural}</small></span><i className={showBoundaries ? "on" : ""} /></button>
        </div>
      </aside>
      {!ready && !mapError && <div className="map-loading" role="status">Carregando indicadores territoriais...</div>}
      {basemapWarning && ready && <div className="map-degraded" role="status"><AlertTriangle size={14} /> Mapa-base indisponível; a malha local continua ativa.</div>}
      {mapError && (
        <div className="map-error" role="alert">
          <AlertTriangle size={20} />
          <strong>Mapa indisponível</strong>
          <span>{mapError} Os indicadores e a lista de {territoryPlural} continuam disponíveis.</span>
          <button type="button" onClick={() => {
            setMapError(null);
            setBasemapWarning(false);
            setRetryKey((value) => value + 1);
          }}><RefreshCw size={15} /> Tentar novamente</button>
        </div>
      )}
      {overlay}
    </div>
  );
}
