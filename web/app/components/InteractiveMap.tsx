"use client";

import { LocateFixed, Minus, Plus, ScanLine } from "lucide-react";
import type {
  ExpressionSpecification,
  GeoJSONSource,
  Map as MapLibreMap,
  Popup as MapLibrePopup,
  StyleSpecification,
} from "maplibre-gl";
import type {
  Feature,
  FeatureCollection,
  LineString,
  MultiPolygon,
  Point,
  Polygon,
  Position,
} from "geojson";
import { useCallback, useEffect, useRef, useState } from "react";

export type NeighborhoodProperties = {
  code: string;
  name: string;
  rpa: number;
  microregion: number;
  areaKm2: number;
};

export type NeighborhoodCollection = FeatureCollection<
  Polygon | MultiPolygon,
  NeighborhoodProperties
>;

export type RouteState =
  | { status: "idle" }
  | { status: "locating" }
  | { status: "select-origin" }
  | { status: "loading" }
  | { status: "success"; distanceKm: number; durationMinutes: number }
  | { status: "error"; message: string };

export type InteractiveMapProps = {
  collection: NeighborhoodCollection;
  selectedCode: string;
  highlightedRpa: number | null;
  routeRequest: number;
  routeMode: "geolocation" | "map";
  onSelect: (code: string) => void;
  onRouteState: (state: RouteState) => void;
};

type Notice = {
  tone: "info" | "success" | "error";
  message: string;
};

type OsrmResponse = {
  code?: string;
  routes?: Array<{
    distance: number;
    duration: number;
    geometry: LineString;
  }>;
};

const RPA_COLORS = [
  { rpa: 1, color: "#F6C84F" },
  { rpa: 2, color: "#56D59D" },
  { rpa: 3, color: "#45C7E8" },
  { rpa: 4, color: "#5D8DFF" },
  { rpa: 5, color: "#AD7DFF" },
  { rpa: 6, color: "#FF8B61" },
] as const;

const rpaColorExpression: ExpressionSpecification = [
  "match",
  ["to-number", ["get", "rpa"]],
  1,
  RPA_COLORS[0].color,
  2,
  RPA_COLORS[1].color,
  3,
  RPA_COLORS[2].color,
  4,
  RPA_COLORS[3].color,
  5,
  RPA_COLORS[4].color,
  6,
  RPA_COLORS[5].color,
  "#64748B",
];

const mapStyle: StyleSpecification = {
  version: 8,
  glyphs: "https://fonts.openmaptiles.org/{fontstack}/{range}.pbf",
  sources: {
    "dark-basemap": {
      type: "raster",
      tiles: [
        "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
        "https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
        "https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
        "https://d.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
      ],
      tileSize: 256,
      minzoom: 0,
      maxzoom: 20,
      attribution:
        "&copy; OpenStreetMap contributors &copy; CARTO",
    },
  },
  layers: [
    {
      id: "background",
      type: "background",
      paint: { "background-color": "#07111D" },
    },
    {
      id: "dark-basemap",
      type: "raster",
      source: "dark-basemap",
      paint: {
        "raster-opacity": 0.93,
        "raster-saturation": -0.28,
        "raster-contrast": 0.2,
        "raster-brightness-min": 0.03,
        "raster-brightness-max": 0.72,
        "raster-fade-duration": 240,
      },
    },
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

const emptyFeatureCollection: FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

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
  if (positions.length === 0) return recifeBounds;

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

  return [
    [west, south],
    [east, north],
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
  if (coordinates.length === 0) return recifeBounds;

  let west = coordinates[0][0];
  let east = coordinates[0][0];
  let south = coordinates[0][1];
  let north = coordinates[0][1];

  for (const coordinate of coordinates) {
    west = Math.min(west, coordinate[0]);
    east = Math.max(east, coordinate[0]);
    south = Math.min(south, coordinate[1]);
    north = Math.max(north, coordinate[1]);
  }

  return [
    [west, south],
    [east, north],
  ] as [[number, number], [number, number]];
}

function cameraDuration(milliseconds: number) {
  if (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return 0;
  }
  return milliseconds;
}

function fillOpacityExpression(
  highlightedRpa: number | null,
): ExpressionSpecification {
  const restingOpacity: number | ExpressionSpecification =
    highlightedRpa === null
      ? 0.46
      : [
          "case",
          [
            "==",
            ["to-number", ["get", "rpa"]],
            highlightedRpa,
          ],
          0.66,
          0.1,
        ];

  return [
    "case",
    ["boolean", ["feature-state", "hover"], false],
    0.78,
    restingOpacity,
  ];
}

function borderOpacityExpression(
  highlightedRpa: number | null,
): number | ExpressionSpecification {
  if (highlightedRpa === null) return 0.88;
  return [
    "case",
    ["==", ["to-number", ["get", "rpa"]], highlightedRpa],
    1,
    0.38,
  ];
}

function labelOpacityExpression(
  highlightedRpa: number | null,
): number | ExpressionSpecification {
  if (highlightedRpa === null) return 0.92;
  return [
    "case",
    ["==", ["to-number", ["get", "rpa"]], highlightedRpa],
    1,
    0.25,
  ];
}

function escapeHtml(value: string) {
  return value.replace(
    /[&<>"]/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "\"": "&quot;",
      })[character] ?? character,
  );
}

function formatArea(value: number) {
  if (!Number.isFinite(value)) return "Área não informada";
  return (
    new Intl.NumberFormat("pt-BR", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(value) + " km²"
  );
}

function locationFeature(
  coordinates: [number, number],
  kind: "location" | "route-origin" | "manual-origin",
): Feature<Point> {
  return {
    type: "Feature",
    properties: { kind },
    geometry: {
      type: "Point",
      coordinates,
    },
  };
}

function setLocationPoint(
  map: MapLibreMap,
  coordinates: [number, number],
  kind: "location" | "route-origin" | "manual-origin",
) {
  const source = map.getSource("user-location") as GeoJSONSource | undefined;
  source?.setData(locationFeature(coordinates, kind));
}

function geolocationErrorMessage(error: GeolocationPositionError) {
  if (error.code === 1) {
    return "Permissão de localização negada. Você pode escolher a origem no mapa.";
  }
  if (error.code === 3) {
    return "A localização demorou demais. Tente novamente ou escolha a origem no mapa.";
  }
  return "Não foi possível obter sua localização. Tente novamente.";
}

export default function InteractiveMap({
  collection,
  selectedCode,
  highlightedRpa,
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
  const highlightedRpaRef = useRef(highlightedRpa);
  const onSelectRef = useRef(onSelect);
  const onRouteStateRef = useRef(onRouteState);
  const awaitingOriginRef = useRef(false);
  const initialOverviewRef = useRef(false);
  const previousSelectedCodeRef = useRef(selectedCode);
  const routeAbortRef = useRef<AbortController | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const [ready, setReady] = useState(false);
  const [awaitingOrigin, setAwaitingOrigin] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    collectionRef.current = collection;
  }, [collection]);

  useEffect(() => {
    selectedCodeRef.current = selectedCode;
  }, [selectedCode]);

  useEffect(() => {
    highlightedRpaRef.current = highlightedRpa;
  }, [highlightedRpa]);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    onRouteStateRef.current = onRouteState;
  }, [onRouteState]);

  const showNotice = useCallback(
    (
      tone: Notice["tone"],
      message: string,
      timeoutMilliseconds = 4200,
    ) => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }

      setNotice({ tone, message });
      if (timeoutMilliseconds > 0) {
        noticeTimerRef.current = window.setTimeout(() => {
          setNotice(null);
          noticeTimerRef.current = null;
        }, timeoutMilliseconds);
      }
    },
    [],
  );

  const enterOriginSelection = useCallback(
    (message = "Clique no mapa para definir a origem da rota.") => {
      awaitingOriginRef.current = true;
      setAwaitingOrigin(true);
      const canvas = mapRef.current?.getCanvas();
      if (canvas) canvas.style.cursor = "crosshair";
      onRouteStateRef.current({ status: "select-origin" });
      showNotice("info", message, 5200);
    },
    [showNotice],
  );

  const drawRoute = useCallback(
    async (origin: [number, number], originKind: "route-origin" | "manual-origin") => {
      const map = mapRef.current;
      const selected = collectionRef.current.features.find(
        (feature) =>
          String(feature.properties.code) ===
          String(selectedCodeRef.current),
      );

      if (!map || !selected) {
        onRouteStateRef.current({
          status: "error",
          message: "O bairro de destino está indisponível.",
        });
        return;
      }

      setLocationPoint(map, origin, originKind);
      const routeSource = map.getSource("active-route") as
        | GeoJSONSource
        | undefined;
      routeSource?.setData(emptyFeatureCollection);

      routeAbortRef.current?.abort();
      const controller = new AbortController();
      routeAbortRef.current = controller;
      onRouteStateRef.current({ status: "loading" });

      try {
        const destination = featureCenter(selected);
        const coordinates =
          origin[0] +
          "," +
          origin[1] +
          ";" +
          destination[0] +
          "," +
          destination[1];
        const response = await fetch(
          "https://router.project-osrm.org/route/v1/driving/" +
            coordinates +
            "?alternatives=false&overview=full&geometries=geojson&steps=false",
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error("Falha no serviço de rotas");

        const payload = (await response.json()) as OsrmResponse;
        const route = payload.routes?.[0];
        if (
          payload.code !== "Ok" ||
          !route?.geometry?.coordinates?.length ||
          !Number.isFinite(route.distance) ||
          !Number.isFinite(route.duration)
        ) {
          throw new Error("Nenhuma rota encontrada");
        }

        const routeFeature: Feature<LineString> = {
          type: "Feature",
          properties: {},
          geometry: route.geometry,
        };
        routeSource?.setData(routeFeature);
        map.fitBounds(routeBounds(route.geometry.coordinates), {
          padding: 72,
          maxZoom: 14.8,
          duration: cameraDuration(920),
        });

        const distanceKm = route.distance / 1000;
        const durationMinutes = route.duration / 60;
        onRouteStateRef.current({
          status: "success",
          distanceKm,
          durationMinutes,
        });
        showNotice(
          "success",
          "Rota calculada até " + selected.properties.name + ".",
        );
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        onRouteStateRef.current({
          status: "error",
          message: "Não foi possível calcular a rota agora.",
        });
        showNotice(
          "error",
          "Não foi possível calcular a rota. Tente novamente em instantes.",
        );
      } finally {
        if (routeAbortRef.current === controller) {
          routeAbortRef.current = null;
        }
      }
    },
    [showNotice],
  );

  const requestRoute = useCallback(() => {
    if (!navigator.geolocation) {
      enterOriginSelection(
        "Geolocalização indisponível. Clique no mapa para escolher a origem.",
      );
      return;
    }

    onRouteStateRef.current({ status: "locating" });
    showNotice("info", "Obtendo sua localização para traçar a rota…", 0);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const origin: [number, number] = [
          position.coords.longitude,
          position.coords.latitude,
        ];
        showNotice("success", "Localização encontrada. Calculando a rota…");
        void drawRoute(origin, "route-origin");
      },
      (error) => {
        enterOriginSelection(geolocationErrorMessage(error));
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      },
    );
  }, [drawRoute, enterOriginSelection, showNotice]);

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

      const popup = new Popup({
        closeButton: false,
        closeOnClick: false,
        offset: 14,
        className: "neighborhood-popup",
      });
      mapRef.current = map;
      popupRef.current = popup;

      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(() => map.resize());
        resizeObserver.observe(containerRef.current);
      }

      map.on("load", () => {
        if (disposed) return;

        map.addSource("neighborhoods", {
          type: "geojson",
          data: collectionRef.current,
          promoteId: "code",
        });
        map.addSource("active-route", {
          type: "geojson",
          data: emptyFeatureCollection,
        });
        map.addSource("user-location", {
          type: "geojson",
          data: emptyFeatureCollection,
        });

        map.addLayer({
          id: "neighborhood-fill",
          type: "fill",
          source: "neighborhoods",
          paint: {
            "fill-color": rpaColorExpression,
            "fill-opacity": fillOpacityExpression(
              highlightedRpaRef.current,
            ),
            "fill-antialias": true,
          },
        });
        map.addLayer({
          id: "neighborhood-selected-fill",
          type: "fill",
          source: "neighborhoods",
          filter: [
            "==",
            ["to-string", ["get", "code"]],
            String(selectedCodeRef.current),
          ],
          paint: {
            "fill-color": rpaColorExpression,
            "fill-opacity": 0.48,
          },
        });
        map.addLayer({
          id: "neighborhood-borders",
          type: "line",
          source: "neighborhoods",
          paint: {
            "line-color": "rgba(226, 245, 255, 0.92)",
            "line-width": [
              "interpolate",
              ["linear"],
              ["zoom"],
              9.5,
              0.7,
              12,
              1.15,
              16,
              2,
            ],
            "line-opacity": borderOpacityExpression(
              highlightedRpaRef.current,
            ),
          },
        });
        map.addLayer({
          id: "neighborhood-selected-glow",
          type: "line",
          source: "neighborhoods",
          filter: [
            "==",
            ["to-string", ["get", "code"]],
            String(selectedCodeRef.current),
          ],
          paint: {
            "line-color": "#62E7FF",
            "line-width": 10,
            "line-opacity": 0.68,
            "line-blur": 7,
          },
        });
        map.addLayer({
          id: "neighborhood-selected-line",
          type: "line",
          source: "neighborhoods",
          filter: [
            "==",
            ["to-string", ["get", "code"]],
            String(selectedCodeRef.current),
          ],
          paint: {
            "line-color": "#F8FDFF",
            "line-width": 2.8,
            "line-opacity": 1,
          },
        });
        map.addLayer({
          id: "neighborhood-labels",
          type: "symbol",
          source: "neighborhoods",
          minzoom: 10.3,
          layout: {
            "text-field": ["coalesce", ["get", "name"], ""],
            "text-font": ["Open Sans Regular"],
            "text-size": [
              "interpolate",
              ["linear"],
              ["zoom"],
              10.3,
              8,
              13,
              10.5,
              16,
              13,
            ],
            "text-letter-spacing": 0.05,
            "text-max-width": 9,
            "text-allow-overlap": false,
            "text-ignore-placement": false,
          },
          paint: {
            "text-color": "#EAF8FF",
            "text-halo-color": "rgba(4, 13, 24, 0.96)",
            "text-halo-width": 1.5,
            "text-halo-blur": 0.5,
            "text-opacity": labelOpacityExpression(
              highlightedRpaRef.current,
            ),
          },
        });
        map.addLayer({
          id: "active-route-casing",
          type: "line",
          source: "active-route",
          layout: {
            "line-cap": "round",
            "line-join": "round",
          },
          paint: {
            "line-color": "rgba(3, 12, 22, 0.86)",
            "line-width": 9,
            "line-opacity": 0.95,
          },
        });
        map.addLayer({
          id: "active-route",
          type: "line",
          source: "active-route",
          layout: {
            "line-cap": "round",
            "line-join": "round",
          },
          paint: {
            "line-color": "#38D7FF",
            "line-width": 5,
            "line-opacity": 1,
          },
        });
        map.addLayer({
          id: "user-location-pulse",
          type: "circle",
          source: "user-location",
          paint: {
            "circle-radius": 14,
            "circle-color": "rgba(56, 215, 255, 0.12)",
            "circle-stroke-color": "rgba(56, 215, 255, 0.42)",
            "circle-stroke-width": 2,
          },
        });
        map.addLayer({
          id: "user-location",
          type: "circle",
          source: "user-location",
          paint: {
            "circle-radius": 6,
            "circle-color": [
              "match",
              ["get", "kind"],
              "manual-origin",
              "#FBBF24",
              "#38D7FF",
            ],
            "circle-stroke-color": "#FFFFFF",
            "circle-stroke-width": 2.2,
          },
        });

        let hoveredId: string | number | null = null;

        map.on("click", "neighborhood-fill", (event) => {
          if (awaitingOriginRef.current) return;
          const code = event.features?.[0]?.properties?.code;
          if (
            (typeof code === "string" || typeof code === "number") &&
            String(code).length > 0
          ) {
            onSelectRef.current(String(code));
          }
        });

        map.on("mousemove", "neighborhood-fill", (event) => {
          if (awaitingOriginRef.current) {
            map.getCanvas().style.cursor = "crosshair";
            popup.remove();
            return;
          }

          const feature = event.features?.[0];
          const featureId = feature?.id ?? feature?.properties?.code;
          if (
            hoveredId !== null &&
            hoveredId !== featureId
          ) {
            map.setFeatureState(
              { source: "neighborhoods", id: hoveredId },
              { hover: false },
            );
          }
          if (
            typeof featureId === "string" ||
            typeof featureId === "number"
          ) {
            hoveredId = featureId;
            map.setFeatureState(
              { source: "neighborhoods", id: featureId },
              { hover: true },
            );
          }

          map.getCanvas().style.cursor = "pointer";
          const properties = feature?.properties as
            | NeighborhoodProperties
            | undefined;
          if (!properties) return;

          popup
            .setLngLat(event.lngLat)
            .setHTML(
              "<strong>Bairro: " +
                escapeHtml(String(properties.name)) +
                "</strong>" +
                "<span>RPA " +
                Number(properties.rpa) +
                " · Microrregião " +
                Number(properties.microregion) +
                "</span>" +
                "<span>" +
                formatArea(Number(properties.areaKm2)) +
                "</span>",
            )
            .addTo(map);
        });

        map.on("mouseleave", "neighborhood-fill", () => {
          if (hoveredId !== null) {
            map.setFeatureState(
              { source: "neighborhoods", id: hoveredId },
              { hover: false },
            );
            hoveredId = null;
          }
          map.getCanvas().style.cursor = awaitingOriginRef.current
            ? "crosshair"
            : "";
          popup.remove();
        });

        map.on("click", (event) => {
          if (!awaitingOriginRef.current) return;
          awaitingOriginRef.current = false;
          setAwaitingOrigin(false);
          map.getCanvas().style.cursor = "";
          popup.remove();
          showNotice("info", "Origem definida. Calculando a rota…");
          void drawRoute(
            [event.lngLat.lng, event.lngLat.lat],
            "manual-origin",
          );
        });

        setReady(true);
      });
    });

    return () => {
      disposed = true;
      resizeObserver?.disconnect();
      routeAbortRef.current?.abort();
      routeAbortRef.current = null;
      popupRef.current?.remove();
      mapRef.current?.remove();
      popupRef.current = null;
      mapRef.current = null;
    };
  }, [drawRoute, showNotice]);

  useEffect(
    () => () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    const source = mapRef.current?.getSource("neighborhoods") as
      | GeoJSONSource
      | undefined;
    source?.setData(collection);
  }, [collection]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;

    map.setPaintProperty(
      "neighborhood-fill",
      "fill-opacity",
      fillOpacityExpression(highlightedRpa),
    );
    map.setPaintProperty(
      "neighborhood-borders",
      "line-opacity",
      borderOpacityExpression(highlightedRpa),
    );
    map.setPaintProperty(
      "neighborhood-labels",
      "text-opacity",
      labelOpacityExpression(highlightedRpa),
    );
  }, [highlightedRpa, ready]);

  useEffect(() => {
    const selectionChanged =
      previousSelectedCodeRef.current !== selectedCode;
    previousSelectedCodeRef.current = selectedCode;

    const map = mapRef.current;
    if (!map || !ready) return;

    for (const layerId of [
      "neighborhood-selected-fill",
      "neighborhood-selected-glow",
      "neighborhood-selected-line",
    ]) {
      map.setFilter(layerId, [
        "==",
        ["to-string", ["get", "code"]],
        String(selectedCode),
      ]);
    }

    if (selectionChanged) {
      routeAbortRef.current?.abort();
      const routeSource = map.getSource("active-route") as
        | GeoJSONSource
        | undefined;
      routeSource?.setData(emptyFeatureCollection);
    }

    if (!initialOverviewRef.current) {
      initialOverviewRef.current = true;
      map.fitBounds(recifeBounds, {
        padding: 34,
        maxZoom: 12,
        duration: 0,
      });
      return;
    }

    if (!selectionChanged) return;
    const feature = collectionRef.current.features.find(
      (item) =>
        String(item.properties.code) === String(selectedCode),
    );
    if (feature) {
      map.fitBounds(featureBounds(feature), {
        padding: 84,
        maxZoom: 15.2,
        duration: cameraDuration(760),
      });
    }
  }, [ready, selectedCode]);

  useEffect(() => {
    if (routeRequest <= 0 || !ready) return;

    const timer = window.setTimeout(() => {
      if (routeMode === "map") {
        enterOriginSelection();
      } else {
        requestRoute();
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [
    enterOriginSelection,
    ready,
    requestRoute,
    routeMode,
    routeRequest,
  ]);

  function locateUser() {
    if (!navigator.geolocation) {
      showNotice(
        "error",
        "Geolocalização não está disponível neste navegador.",
      );
      return;
    }

    showNotice("info", "Buscando sua localização…", 0);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coordinates: [number, number] = [
          position.coords.longitude,
          position.coords.latitude,
        ];
        const map = mapRef.current;
        if (map) {
          setLocationPoint(map, coordinates, "location");
          map.easeTo({
            center: coordinates,
            zoom: 15,
            duration: cameraDuration(760),
          });
        }
        showNotice("success", "Sua localização foi encontrada.");
      },
      (error) => {
        showNotice("error", geolocationErrorMessage(error));
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 30000,
      },
    );
  }

  function showRecifeOverview() {
    mapRef.current?.fitBounds(recifeBounds, {
      padding: 34,
      maxZoom: 12,
      duration: cameraDuration(760),
    });
  }

  return (
    <div
      className="interactive-map"
      data-testid="interactive-map"
      data-route-mode={routeMode}
      aria-busy={!ready}
      aria-label="Mapa interativo dos bairros do Recife"
    >
      <div ref={containerRef} className="map-canvas" />
      <div className="map-radar-sweep" aria-hidden="true" />
      <div
        className={"map-crosshair" + (awaitingOrigin ? " is-active" : "")}
        aria-hidden="true"
      />

      <div className="map-controls" aria-label="Controles do mapa">
        <button
          type="button"
          onClick={() =>
            mapRef.current?.zoomIn({
              duration: cameraDuration(280),
            })
          }
          aria-label="Aumentar zoom"
          title="Aumentar zoom"
          disabled={!ready}
        >
          <Plus size={17} />
        </button>
        <button
          type="button"
          onClick={() =>
            mapRef.current?.zoomOut({
              duration: cameraDuration(280),
            })
          }
          aria-label="Diminuir zoom"
          title="Diminuir zoom"
          disabled={!ready}
        >
          <Minus size={17} />
        </button>
        <button
          type="button"
          onClick={showRecifeOverview}
          aria-label="Ver Recife inteiro"
          title="Ver Recife inteiro"
          disabled={!ready}
        >
          <ScanLine size={17} />
        </button>
        <button
          type="button"
          onClick={locateUser}
          aria-label="Minha localização"
          title="Minha localização"
          disabled={!ready}
        >
          <LocateFixed size={17} />
        </button>
      </div>

      <div className="map-legend" aria-label="Legenda das RPAs">
        {RPA_COLORS.map(({ rpa, color }) => (
          <span key={rpa}>
            <i
              className={"legend-rpa legend-rpa-" + rpa}
              style={{ backgroundColor: color }}
            />
            RPA {rpa}
          </span>
        ))}
      </div>

      {notice && (
        <div
          className={"map-notice map-notice-" + notice.tone}
          role={notice.tone === "error" ? "alert" : "status"}
        >
          {notice.message}
        </div>
      )}

      {awaitingOrigin && (
        <div className="origin-prompt" role="status">
          Clique no mapa para definir a origem
        </div>
      )}
    </div>
  );
}
