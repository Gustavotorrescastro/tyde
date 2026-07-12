"use client";

import {
  Antenna,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  GripVertical,
  Moon,
  Radio,
  Search,
  Signal,
  Sun,
  TriangleAlert,
  WifiOff,
} from "lucide-react";
import { type CSSProperties, type PointerEvent as ReactPointerEvent, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import InteractiveMap, {
  featureCenter,
  type HealthSignal,
  type NeighborhoodCollection,
  type Severity,
  type SensorHighlightMode,
  type SensorNode,
} from "./components/InteractiveMap";
import RecifeGeometry from "./recife-neighborhoods.json";

type DiseaseFilter = "all" | "arbovirus" | "leptospirosis" | "dda";
type Trend = "up" | "stable" | "down";
type Theme = "dark" | "light";
type MarkerFilter = "all" | Severity;
type DashboardFilters = { neighborhoodCode: string; disease: DiseaseFilter; marker: MarkerFilter };
type InformationFocus = "installed" | "online" | "triggered" | "offline";

type NeighborhoodRisk = {
  code: string;
  name: string;
  rpa: number;
  microregion: number;
  score: number;
  severity: Severity;
  signal: HealthSignal;
  disease: Exclude<DiseaseFilter, "all"> | "regular";
  trend: Trend;
  variation: number;
  markerPressure: number;
  epidemiologicalHistory: number;
  climateThreat: number;
  hydrologicalCondition: number;
  obstruction: number;
  sewage: number;
};

const geography = RecifeGeometry as unknown as NeighborhoodCollection;

const signalMeta: Record<HealthSignal, { shortLabel: string; color: string }> = {
  green: { shortLabel: "Regular", color: "#45D39A" },
  orange: { shortLabel: "Arboviroses", color: "#F59E0B" },
  red: { shortLabel: "Leptospirose", color: "#EF4444" },
  purple: { shortLabel: "DDA", color: "#A78BFA" },
};

const severityMeta: Record<Severity, { label: string; color: string }> = {
  severe: { label: "Grave", color: "#DC2626" },
  moderate: { label: "Moderada", color: "#F59E0B" },
  light: { label: "Leve", color: "#22C55E" },
};

const severityWeights: Record<Severity, number> = { severe: 100, moderate: 60, light: 25 };

const defaultFilters: DashboardFilters = { neighborhoodCode: "all", disease: "all", marker: "all" };

function matchesFilters(risk: NeighborhoodRisk, filters: DashboardFilters) {
  return (filters.neighborhoodCode === "all" || risk.code === filters.neighborhoodCode)
    && (filters.disease === "all" || risk.disease === filters.disease)
    && (filters.marker === "all" || risk.severity === filters.marker);
}

function hashCode(value: string) {
  return [...value].reduce((sum, character, index) => sum + character.charCodeAt(0) * (index + 5), 0);
}

function severityFor(value: number): Severity {
  if (value >= 70) return "severe";
  if (value >= 48) return "moderate";
  return "light";
}

function riskFor(feature: NeighborhoodCollection["features"][number]): NeighborhoodRisk {
  const { code, name, rpa, microregion } = feature.properties;
  const seed = hashCode(`${code}-${name}`);
  const obstruction = 18 + (seed % 78);
  const sewage = 14 + ((seed * 3 + rpa * 17) % 83);
  const markerPressure = Math.round((severityWeights[severityFor(obstruction)] + severityWeights[severityFor(sewage)]) / 2);
  const epidemiologicalHistory = 26 + ((seed * 11 + microregion * 7) % 70);
  const climateThreat = 20 + ((seed * 7 + microregion * 19) % 78);
  const hydrologicalCondition = 22 + ((seed * 5 + rpa * 13) % 73);
  const score = Math.round(markerPressure * 0.35 + epidemiologicalHistory * 0.25 + climateThreat * 0.2 + hydrologicalCondition * 0.2);
  const severity = severityFor(score);
  const riskSelector = seed % 3;
  const signal: HealthSignal = severity === "light"
    ? "green"
    : riskSelector === 0
      ? "red"
      : riskSelector === 1
        ? "purple"
        : "orange";
  const disease = signal === "orange" ? "arbovirus" : signal === "red" ? "leptospirosis" : signal === "purple" ? "dda" : "regular";
  const variation = ((seed % 27) - 8) / 2;
  const trend: Trend = variation > 2 ? "up" : variation < -2 ? "down" : "stable";

  return { code, name, rpa, microregion, score, severity, signal, disease, trend, variation, markerPressure, epidemiologicalHistory, climateThreat, hydrologicalCondition, obstruction, sewage };
}

function sensorsFor(feature: NeighborhoodCollection["features"][number], risk: NeighborhoodRisk): SensorNode[] {
  const center = featureCenter(feature);
  const seed = hashCode(feature.properties.code);
  const types: SensorNode["type"][] = risk.score >= 65 ? ["obstruction", "sewage", "water-level"] : ["obstruction", "sewage"];
  return types.map((type, index) => {
    const offline = (seed + index * 11) % 29 === 0;
    const attention = !offline && (seed + index * 7) % 17 === 0;
    const reading = type === "obstruction"
      ? Math.min(100, risk.obstruction + index * 2)
      : type === "sewage"
        ? Math.min(100, risk.sewage + index * 3)
        : Math.round(18 + risk.hydrologicalCondition * 0.7);
    return {
      id: `RPA${risk.rpa}-${feature.properties.code.padStart(2, "0")}-${index + 1}`,
      neighborhoodCode: feature.properties.code,
      neighborhoodName: feature.properties.name,
      coordinates: [center[0] + (index - 1) * 0.00105, center[1] + ((seed + index) % 3 - 1) * 0.0008],
      type,
      signal: risk.signal,
      severity: severityFor(reading),
      connectivity: offline ? "offline" : attention ? "attention" : "online",
      reading,
      unit: type === "water-level" ? "cm" : "%",
      battery: offline ? 0 : 42 + ((seed + index * 13) % 57),
      lastSeen: offline ? "há 2h" : `${2 + ((seed + index) % 8)} min`,
    };
  });
}

function sensorMatchesInformationFocus(sensor: SensorNode, focus: InformationFocus) {
  if (focus === "online") return sensor.connectivity !== "offline";
  if (focus === "triggered") return sensor.signal !== "green";
  if (focus === "offline") return sensor.connectivity === "offline";
  return true;
}

function TrendIcon({ trend }: { trend: Trend }) {
  if (trend === "up") return <ArrowUp size={12} />;
  if (trend === "down") return <ArrowDown size={12} />;
  return <ArrowRight size={12} />;
}

export default function SelfCareNetworkDashboard() {
  const risks = useMemo(() => geography.features.map(riskFor), []);
  const riskByCode = useMemo(() => new Map(risks.map((risk) => [risk.code, risk])), [risks]);
  const ranked = useMemo(() => [...risks].sort((left, right) => right.score - left.score), [risks]);
  const neighborhoodOptions = useMemo(() => [...risks].sort((left, right) => left.name.localeCompare(right.name, "pt-BR")), [risks]);
  const sensors = useMemo(() => geography.features.flatMap((feature) => sensorsFor(feature, riskByCode.get(feature.properties.code)!)), [riskByCode]);
  const sensorsById = useMemo(() => new Map(sensors.map((sensor) => [sensor.id, sensor])), [sensors]);
  const [selectedCode, setSelectedCode] = useState(ranked[0].code);
  const [selectedSensorId, setSelectedSensorId] = useState<string | null>(null);
  const [draftFilters, setDraftFilters] = useState<DashboardFilters>(defaultFilters);
  const [appliedFilters, setAppliedFilters] = useState<DashboardFilters>(defaultFilters);
  const [informationFocus, setInformationFocus] = useState<InformationFocus>("installed");
  const [theme, setTheme] = useState<Theme>("dark");
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [leftWidth, setLeftWidth] = useState(296);
  const [rightWidth, setRightWidth] = useState(326);

  const selectedRisk = riskByCode.get(selectedCode) ?? ranked[0];
  const selectedSensor = (selectedSensorId ? sensorsById.get(selectedSensorId) : undefined)
    ?? sensors.find((sensor) => sensor.neighborhoodCode === selectedRisk.code);

  const mapCollection = useMemo(() => ({
    ...geography,
    features: geography.features.map((feature) => ({
      ...feature,
      properties: {
        ...feature.properties,
        priorityScore: riskByCode.get(feature.properties.code)?.score ?? 0,
        prioritySeverity: riskByCode.get(feature.properties.code)?.severity ?? "light",
      },
    })),
  }) as NeighborhoodCollection, [riskByCode]);

  const filteredRanking = ranked.filter((risk) => matchesFilters(risk, appliedFilters));
  const visibleCodes = new Set(filteredRanking.map((risk) => risk.code));
  const visibleSensors = sensors.filter((sensor) => visibleCodes.has(sensor.neighborhoodCode));
  const sensorHighlightMode: SensorHighlightMode = informationFocus === "installed" ? "all" : informationFocus;

  function selectNeighborhood(code: string) {
    setSelectedCode(code);
    const firstSensor = sensors.find((sensor) => sensor.neighborhoodCode === code);
    setSelectedSensorId(firstSensor?.id ?? null);
  }

  function selectSensor(sensorId: string) {
    const sensor = sensorsById.get(sensorId);
    if (!sensor) return;
    setSelectedSensorId(sensorId);
    setSelectedCode(sensor.neighborhoodCode);
  }

  function applyFilters() {
    setAppliedFilters(draftFilters);
    const firstMatch = ranked.find((risk) => matchesFilters(risk, draftFilters));
    if (firstMatch) selectNeighborhood(firstMatch.code);
  }

  function selectInformationFocus(focus: InformationFocus) {
    setInformationFocus(focus);
    const firstMatch = visibleSensors.find((sensor) => sensorMatchesInformationFocus(sensor, focus));
    if (firstMatch) selectSensor(firstMatch.id);
  }

  function toggleTheme() {
    const nextTheme: Theme = theme === "dark" ? "light" : "dark";
    const viewTransitionDocument = document as Document & {
      startViewTransition?: (update: () => void) => { finished: Promise<void> };
    };
    const startViewTransition = viewTransitionDocument.startViewTransition;
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!startViewTransition || prefersReducedMotion) {
      setTheme(nextTheme);
      return;
    }

    document.documentElement.dataset.themeTransition = `to-${nextTheme}`;
    const transition = startViewTransition.call(viewTransitionDocument, () => {
      flushSync(() => setTheme(nextTheme));
    });
    transition.finished.finally(() => {
      delete document.documentElement.dataset.themeTransition;
    });
  }

  function startResize(side: "left" | "right", event: ReactPointerEvent<HTMLDivElement>) {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = side === "left" ? leftWidth : rightWidth;
    const move = (moveEvent: PointerEvent) => {
      const delta = side === "left" ? moveEvent.clientX - startX : startX - moveEvent.clientX;
      const nextWidth = Math.max(240, Math.min(430, startWidth + delta));
      if (side === "left") setLeftWidth(nextWidth);
      else setRightWidth(nextWidth);
    };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      document.body.classList.remove("is-resizing-panels");
    };
    document.body.classList.add("is-resizing-panels");
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
  }

  return (
    <main className="network-app" data-theme={theme}>
      <header className="network-header">
        <span className="header-product">Painel territorial de saúde</span>
        <div className="network-brand" aria-label="TYDE"><span className="network-logo-image" aria-hidden="true" /></div>
        <div className="network-header-actions">
          <span className="header-update"><Radio size={13} /> 214 sensores monitorados</span>
          <button type="button" className="theme-toggle" onClick={toggleTheme} aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"} title={theme === "dark" ? "Tema claro" : "Tema escuro"}>
            <Sun size={16} className="theme-sun" />
            <Moon size={16} className="theme-moon" />
          </button>
        </div>
      </header>

      <div
        className="network-workspace"
        style={{
          "--left-panel-width": leftCollapsed ? "42px" : `${leftWidth}px`,
          "--right-panel-width": rightCollapsed ? "42px" : `${rightWidth}px`,
        } as CSSProperties}
      >
        <aside className={`filter-panel network-panel ${leftCollapsed ? "is-collapsed" : ""}`} aria-label="Filtros territoriais">
          {leftCollapsed ? <button type="button" className="collapsed-panel-control" onClick={() => setLeftCollapsed(false)} title="Abrir filtros" aria-label="Abrir filtros"><ChevronsRight size={18} /><span>Filtros</span></button> : <>
            <div className="network-panel-heading"><div><span className="network-eyebrow">Refinar mapa</span><h1>Filtros</h1></div><button type="button" className="panel-collapse-button" onClick={() => setLeftCollapsed(true)} title="Fechar filtros" aria-label="Fechar filtros"><ChevronsLeft size={17} /></button></div>
            <form className="filter-form" onSubmit={(event) => { event.preventDefault(); applyFilters(); }}>
              <label className="filter-field"><span>Bairro</span><span className="filter-select"><select value={draftFilters.neighborhoodCode} onChange={(event) => setDraftFilters((current) => ({ ...current, neighborhoodCode: event.target.value }))}><option value="all">Todos os bairros</option>{neighborhoodOptions.map((risk) => <option value={risk.code} key={risk.code}>{risk.name}</option>)}</select><ChevronDown size={15} /></span></label>
              <label className="filter-field"><span>Doença</span><span className="filter-select"><select value={draftFilters.disease} onChange={(event) => setDraftFilters((current) => ({ ...current, disease: event.target.value as DiseaseFilter }))}><option value="all">Todas as situações</option><option value="arbovirus">Arboviroses</option><option value="leptospirosis">Leptospirose</option><option value="dda">Doenças diarreicas</option></select><ChevronDown size={15} /></span></label>
              <label className="filter-field"><span>Marcador</span><span className="filter-select"><select value={draftFilters.marker} onChange={(event) => setDraftFilters((current) => ({ ...current, marker: event.target.value as MarkerFilter }))}><option value="all">Todas as severidades</option><option value="severe">Grave</option><option value="moderate">Moderada</option><option value="light">Leve</option></select><ChevronDown size={15} /></span></label>
              <div className="filter-summary"><span>Resultado atual</span><strong>{filteredRanking.length} bairros</strong></div>
              <button type="submit" className="filter-submit"><Search size={16} /> Aplicar filtros</button>
            </form>
          </>}
        </aside>

        <div className={`panel-resizer panel-resizer-left ${leftCollapsed ? "is-hidden" : ""}`} onPointerDown={(event) => startResize("left", event)} role="separator" aria-orientation="vertical" aria-label="Redimensionar filtros"><GripVertical size={13} /></div>

        <div className="map-information-column">
          <section className="sensor-map-panel network-panel" aria-labelledby="sensor-map-title">
            <div className="sensor-map-header">
              <div><span className="network-eyebrow">Mapa territorial</span><h2 id="sensor-map-title">Rede de sensores do Recife</h2></div>
              <div className="map-network-status"><i /><span><strong>{selectedRisk.name}</strong><small>RPA {selectedRisk.rpa} · prioridade {selectedRisk.score}</small></span></div>
            </div>
            <InteractiveMap collection={mapCollection} sensors={visibleSensors} selectedCode={selectedCode} selectedSensorId={selectedSensor?.id ?? null} sensorHighlightMode={sensorHighlightMode} highlightedRpa={null} theme={theme} onSelect={selectNeighborhood} onSensorSelect={selectSensor} />
            <div className="health-signal-legend" aria-label="Legenda de severidade dos marcadores">
              {(["severe", "moderate", "light"] as Severity[]).map((severity) => <span key={severity}><i style={{ background: severityMeta[severity].color }} />{severityMeta[severity].label}</span>)}
              <b><span className="offline-marker" /> Sensor offline</b>
            </div>
          </section>

          <section className="network-information" aria-label="Informações da rede">
            <div className="information-heading">Informações</div>
            <div className="information-grid">
              <button type="button" className={`information-card ${informationFocus === "installed" ? "active" : ""}`} onClick={() => selectInformationFocus("installed")} aria-pressed={informationFocus === "installed"}><Antenna size={16} /><span>Sensores instalados</span><strong>214</strong><small>lixo, esgoto e nível</small></button>
              <button type="button" className={`information-card ${informationFocus === "online" ? "active" : ""}`} onClick={() => selectInformationFocus("online")} aria-pressed={informationFocus === "online"}><Signal size={16} /><span>Sensores online</span><strong>190</strong><small>89% da malha</small></button>
              <button type="button" className={`information-card ${informationFocus === "triggered" ? "active" : ""}`} onClick={() => selectInformationFocus("triggered")} aria-pressed={informationFocus === "triggered"}><TriangleAlert size={16} /><span>Semáforos acionados</span><strong>84</strong><small>laranja, vermelho ou roxo</small></button>
              <button type="button" className={`information-card ${informationFocus === "offline" ? "active" : ""}`} onClick={() => selectInformationFocus("offline")} aria-pressed={informationFocus === "offline"}><WifiOff size={16} /><span>Nós sem resposta</span><strong>14</strong></button>
            </div>
          </section>
        </div>

        <div className={`panel-resizer panel-resizer-right ${rightCollapsed ? "is-hidden" : ""}`} onPointerDown={(event) => startResize("right", event)} role="separator" aria-orientation="vertical" aria-label="Redimensionar prioridades"><GripVertical size={13} /></div>

        <aside className={`priority-panel network-panel ${rightCollapsed ? "is-collapsed" : ""}`} aria-label="Prioridade de atenção">
          {rightCollapsed ? <button type="button" className="collapsed-panel-control" onClick={() => setRightCollapsed(false)} title="Abrir prioridades" aria-label="Abrir prioridades"><ChevronsLeft size={18} /><span>Prioridade</span></button> : <>
            <div className="network-panel-heading"><div><span className="network-eyebrow">Ranking territorial</span><h2>Prioridade de atenção</h2></div><button type="button" className="panel-collapse-button" onClick={() => setRightCollapsed(true)} title="Fechar prioridades" aria-label="Fechar prioridades"><ChevronsRight size={17} /></button></div>
            <div className="priority-columns"><span># · Bairro</span><span>Índice</span></div>
            <div className="priority-list">
              {filteredRanking.map((risk) => {
                const position = ranked.findIndex((item) => item.code === risk.code) + 1;
                const meta = severityMeta[risk.severity];
                return <button key={risk.code} className={selectedCode === risk.code ? "active" : ""} onClick={() => selectNeighborhood(risk.code)}>
                  <b>{position}</b><i style={{ background: meta.color }} /><span><strong>{risk.name}</strong><small>RPA {risk.rpa} · {signalMeta[risk.signal].shortLabel}</small></span>
                  <span className={`priority-trend trend-${risk.trend}`}><TrendIcon trend={risk.trend} /><small>{risk.variation > 0 ? "+" : ""}{risk.variation.toFixed(1)}%</small></span><em>{risk.score}</em>
                </button>;
              })}
              {filteredRanking.length === 0 && <div className="priority-empty"><Search size={18} /><strong>Nenhum bairro encontrado</strong><span>Altere os filtros e tente novamente.</span></div>}
            </div>
            <p className="priority-note">Marcadores 35% · histórico epidemiológico 25% · ameaça climática 20% · condição hidrológica 20%.</p>
          </>}
        </aside>
      </div>
    </main>
  );
}
