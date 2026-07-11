"use client";

import { LocateFixed, Minus, Plus, ScanLine } from "lucide-react";
import type {
  ExpressionSpecification,
  GeoJSONSource,
  Map as MapLibreMap,
  Popup as MapLibrePopup,
  StyleSpecification,
} from "maplibre-gl";
import type { Feature, FeatureCollection, LineString, MultiPolygon, Polygon, Position } from "geojson";
import { useCallback, useEffect, useRef, useState } from "react";

export type Priority = "critical" | "moderate" | "light" | "nodata";

export type MunicipalityProperties = {
  code: string;
  name: string;
  priority: Priority;
  incidence100k: number | null;
  accumulatedNotifications: number | null;
  week: number | null;
  alertLevel: number | null;
};

export type MunicipalityCollection = FeatureCollection<Polygon | MultiPolygon, MunicipalityProperties>;

export type RouteState =
  | { status: "idle" }
  | { status: "locating" }
  | { status: "select-origin" }
  | { status: "loading" }
  | { status: "success"; distanceKm: number; durationMinutes: number }
  | { status: "error"; message: string };

type InteractiveMapProps = {
  collection: MunicipalityCollection;
  selectedCode: string;
  routeRequest: number;
  routeMode: "geolocation" | "map";
  onSelect: (code: string) => void;
  onRouteState: (state: RouteState) => void;
};

const priorityColorExpression: ExpressionSpecification = [
  "match",
  ["get", "priority"],
  "critical",
  "#C7362F",
  "moderate",
  "#D68A00",
  "light",
  "#2C8C67",
  "#A8B2BA",
];

const mapStyle: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "© OpenStreetMap contributors",
    },
  },
  layers: [
    { id: "background", type: "background", paint: { "background-color": "#DCE5E8" } },
    {
      id: "osm",
      type: "raster",
      source: "osm",
      paint: {
        "raster-saturation": -0.72,
        "raster-contrast": 0.08,
        "raster-brightness-min": 0.24,
        "raster-brightness-max": 0.93,
        "raster-opacity": 0.7,
      },
    },
  ],
};

const mainlandBounds: [[number, number], [number, number]] = [
  [-41.5, -9.65],
  [-34.72, -7.08],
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
  const longitudes = positions.map((position) => position[0]);
  const latitudes = positions.map((position) => position[1]);
  return [
    [Math.min(...longitudes), Math.min(...latitudes)],
    [Math.max(...longitudes), Math.max(...latitudes)],
  ] as [[number, number], [number, number]];
}

export function featureCenter(feature: Feature<Polygon | MultiPolygon>) {
  const bounds = featureBounds(feature);
  return [
    (bounds[0][0] + bounds[1][0]) / 2,
    (bounds[0][1] + bounds[1][1]) / 2,
  ] as [number, number];
}

function routeBounds(coordinates: Position[]) {
  const longitudes = coordinates.map((position) => position[0]);
  const latitudes = coordinates.map((position) => position[1]);
  return [
    [Math.min(...longitudes), Math.min(...latitudes)],
    [Math.max(...longitudes), Math.max(...latitudes)],
  ] as [[number, number], [number, number]];
}

function formatNumber(value: number | null) {
  if (value === null) return "Sem dado";
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(value);
}

function priorityLabel(priority: Priority) {
  if (priority === "critical") return "Crítica";
  if (priority === "moderate") return "Moderada";
  if (priority === "light") return "Leve";
  return "Sem dado";
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"]/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
  })[character] ?? character);
}

export default function InteractiveMap({
  collection,
  selectedCode,
  routeRequest,
  routeMode,
  onSelect,
  onRouteState,
}: InteractiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const popupRef = useRef<MapLibrePopup | null>(null);
  const collectionRef = useRef(collection);
  const selectedCodeRef = useRef(selectedCode);
  const onSelectRef = useRef(onSelect);
  const onRouteStateRef = useRef(onRouteState);
  const awaitingOriginRef = useRef(false);
  const initialOverviewRef = useRef(false);
  const [ready, setReady] = useState(false);
  const [awaitingOrigin, setAwaitingOrigin] = useState(false);

  useEffect(() => {
    collectionRef.current = collection;
  }, [collection]);

  useEffect(() => {
    selectedCodeRef.current = selectedCode;
  }, [selectedCode]);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    onRouteStateRef.current = onRouteState;
  }, [onRouteState]);

  const drawRoute = useCallback(async (origin: [number, number]) => {
    const map = mapRef.current;
    const selected = collectionRef.current.features.find((feature) => feature.properties.code === selectedCodeRef.current);
    if (!map || !selected) {
      onRouteStateRef.current({ status: "error", message: "Destino indisponível." });
      return;
    }

    if (selected.properties.code === "2605459") {
      onRouteStateRef.current({ status: "error", message: "Rota terrestre indisponível para Fernando de Noronha." });
      return;
    }

    const destination = featureCenter(selected);
    onRouteStateRef.current({ status: "loading" });

    try {
      const coordinates = `${origin[0]},${origin[1]};${destination[0]},${destination[1]}`;
      const response = await fetch(`https://router.project-osrm.org/route/v1/driving/${coordinates}?overview=full&geometries=geojson&steps=false`);
      if (!response.ok) throw new Error("Falha no serviço de rotas");
      const payload = await response.json();
      const route = payload.routes?.[0];
      if (payload.code !== "Ok" || !route?.geometry?.coordinates?.length) throw new Error("Nenhuma rota encontrada");

      const routeFeature: Feature<LineString> = {
        type: "Feature",
        properties: {},
        geometry: route.geometry,
      };
      const source = map.getSource("active-route") as GeoJSONSource | undefined;
      source?.setData(routeFeature);
      map.fitBounds(routeBounds(route.geometry.coordinates), { padding: 72, maxZoom: 12, duration: 850 });
      onRouteStateRef.current({
        status: "success",
        distanceKm: route.distance / 1000,
        durationMinutes: route.duration / 60,
      });
    } catch {
      onRouteStateRef.current({ status: "error", message: "Não foi possível calcular a rota agora." });
    }
  }, []);

  const requestRoute = useCallback(() => {
    if (!navigator.geolocation) {
      awaitingOriginRef.current = true;
      setAwaitingOrigin(true);
      onRouteStateRef.current({ status: "select-origin" });
      return;
    }

    onRouteStateRef.current({ status: "locating" });
    navigator.geolocation.getCurrentPosition(
      (position) => void drawRoute([position.coords.longitude, position.coords.latitude]),
      () => {
        awaitingOriginRef.current = true;
        setAwaitingOrigin(true);
        onRouteStateRef.current({ status: "select-origin" });
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
    );
  }, [drawRoute]);

  useEffect(() => {
    let disposed = false;

    void import("maplibre-gl").then(({ Map, Popup }) => {
      if (disposed || !containerRef.current || mapRef.current) return;

      const map = new Map({
        container: containerRef.current,
        style: mapStyle,
        center: [-37.9, -8.35],
        zoom: 5.55,
        minZoom: 4.3,
        maxZoom: 14,
        maxBounds: [[-42.5, -10.4], [-31.7, -3.1]],
        renderWorldCopies: false,
        attributionControl: true,
      });
      const popup = new Popup({ closeButton: false, closeOnClick: false, offset: 12 });
      mapRef.current = map;
      popupRef.current = popup;

      map.on("load", () => {
        if (disposed) return;
        map.addSource("municipalities", { type: "geojson", data: collectionRef.current });
        map.addSource("active-route", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        });
        map.addLayer({
          id: "municipality-fill",
          type: "fill",
          source: "municipalities",
          paint: {
            "fill-color": priorityColorExpression,
            "fill-opacity": 0.64,
          },
        });
        map.addLayer({
          id: "municipality-borders",
          type: "line",
          source: "municipalities",
          paint: {
            "line-color": "rgba(255,255,255,0.72)",
            "line-width": 0.7,
          },
        });
        map.addLayer({
          id: "municipality-selected",
          type: "line",
          source: "municipalities",
          filter: ["==", ["get", "code"], selectedCodeRef.current],
          paint: {
            "line-color": "#176FA8",
            "line-width": 4,
            "line-blur": 0.4,
          },
        });
        map.addLayer({
          id: "route-casing",
          type: "line",
          source: "active-route",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": "#FFFFFF", "line-width": 8, "line-opacity": 0.86 },
        });
        map.addLayer({
          id: "route-line",
          type: "line",
          source: "active-route",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": "#176FA8", "line-width": 5 },
        });

        map.on("click", "municipality-fill", (event) => {
          if (awaitingOriginRef.current) return;
          const code = event.features?.[0]?.properties?.code;
          if (typeof code === "string") onSelectRef.current(code);
        });
        map.on("mousemove", "municipality-fill", (event) => {
          map.getCanvas().style.cursor = "pointer";
          const properties = event.features?.[0]?.properties as MunicipalityProperties | undefined;
          if (!properties) return;
          popup
            .setLngLat(event.lngLat)
            .setHTML(`
              <strong>${escapeHtml(properties.name)}</strong>
              <span>${priorityLabel(properties.priority)} · ${formatNumber(Number(properties.incidence100k))} / 100 mil</span>
            `)
            .addTo(map);
        });
        map.on("mouseleave", "municipality-fill", () => {
          map.getCanvas().style.cursor = "";
          popup.remove();
        });
        map.on("click", (event) => {
          if (!awaitingOriginRef.current) return;
          awaitingOriginRef.current = false;
          setAwaitingOrigin(false);
          void drawRoute([event.lngLat.lng, event.lngLat.lat]);
        });

        setReady(true);
      });
    });

    return () => {
      disposed = true;
      popupRef.current?.remove();
      mapRef.current?.remove();
      popupRef.current = null;
      mapRef.current = null;
    };
  }, [drawRoute]);

  useEffect(() => {
    const source = mapRef.current?.getSource("municipalities") as GeoJSONSource | undefined;
    source?.setData(collection);
  }, [collection]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    map.setFilter("municipality-selected", ["==", ["get", "code"], selectedCode]);
    if (!initialOverviewRef.current) {
      initialOverviewRef.current = true;
      map.fitBounds(mainlandBounds, { padding: 44, duration: 0 });
      return;
    }
    const feature = collectionRef.current.features.find((item) => item.properties.code === selectedCode);
    if (feature) map.fitBounds(featureBounds(feature), { padding: 82, maxZoom: 8.7, duration: 620 });
  }, [ready, selectedCode]);

  useEffect(() => {
    if (routeRequest <= 0 || !ready) return;
    const timer = window.setTimeout(() => {
      if (routeMode === "map") {
        awaitingOriginRef.current = true;
        setAwaitingOrigin(true);
        onRouteStateRef.current({ status: "select-origin" });
      } else {
        requestRoute();
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [ready, requestRoute, routeMode, routeRequest]);

  function locateUser() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((position) => {
      mapRef.current?.easeTo({
        center: [position.coords.longitude, position.coords.latitude],
        zoom: 10,
        duration: 700,
      });
    });
  }

  return (
    <div className="interactive-map" data-testid="interactive-map">
      <div ref={containerRef} className="map-canvas" />

      <div className="map-controls" aria-label="Controles do mapa">
        <button type="button" onClick={() => mapRef.current?.zoomIn({ duration: 240 })} aria-label="Aumentar zoom" title="Aumentar zoom"><Plus size={17} /></button>
        <button type="button" onClick={() => mapRef.current?.zoomOut({ duration: 240 })} aria-label="Diminuir zoom" title="Diminuir zoom"><Minus size={17} /></button>
        <button type="button" onClick={() => mapRef.current?.fitBounds(mainlandBounds, { padding: 44, duration: 620 })} aria-label="Ver Pernambuco" title="Ver Pernambuco"><ScanLine size={17} /></button>
        <button type="button" onClick={locateUser} aria-label="Minha localização" title="Minha localização"><LocateFixed size={17} /></button>
      </div>

      <div className="map-legend" aria-label="Legenda do mapa">
        <span><i className="legend-critical" />Crítica</span>
        <span><i className="legend-moderate" />Moderada</span>
        <span><i className="legend-light" />Leve</span>
        <span><i className="legend-nodata" />Sem dado</span>
      </div>

      {awaitingOrigin && <div className="origin-prompt" role="status">Clique no mapa para definir a origem</div>}
    </div>
  );
}
