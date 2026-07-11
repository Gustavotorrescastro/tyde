"use client";

import {
  Activity,
  Antenna,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BatteryMedium,
  CloudRain,
  ChevronsLeft,
  ChevronsRight,
  Droplets,
  Gauge,
  GripVertical,
  Layers3,
  Moon,
  Network,
  Radio,
  Rat,
  Search,
  Signal,
  Sun,
  Trash2,
  TriangleAlert,
  Waves,
  WifiOff,
} from "lucide-react";
import { type CSSProperties, type PointerEvent as ReactPointerEvent, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import InteractiveMap, {
  featureCenter,
  type HealthSignal,
  type NeighborhoodCollection,
  type Severity,
  type SensorNode,
} from "./components/InteractiveMap";
import RecifeGeometry from "./recife-neighborhoods.json";

type DiseaseFilter = "all" | "arbovirus" | "leptospirosis" | "dda";
type Trend = "up" | "stable" | "down";
type Theme = "dark" | "light";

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

const signalMeta: Record<HealthSignal, { label: string; shortLabel: string; disease: string; color: string; icon: typeof Activity }> = {
  green: { label: "Monitoramento regular", shortLabel: "Regular", disease: "Sem gatilho sanitário", color: "#45D39A", icon: Signal },
  orange: { label: "Atenção para arboviroses", shortLabel: "Arboviroses", disease: "Aedes aegypti e água parada", color: "#F59E0B", icon: Activity },
  red: { label: "Risco de leptospirose", shortLabel: "Leptospirose", disease: "Esgoto e transbordo de canais", color: "#EF4444", icon: Rat },
  purple: { label: "Risco de doenças diarreicas", shortLabel: "DDA", disease: "Contaminação da água local", color: "#A78BFA", icon: Droplets },
};

const severityMeta: Record<Severity, { label: string; color: string }> = {
  severe: { label: "Grave", color: "#DC2626" },
  moderate: { label: "Moderada", color: "#F59E0B" },
  light: { label: "Leve", color: "#22C55E" },
};

const severityWeights: Record<Severity, number> = { severe: 100, moderate: 60, light: 25 };

const sensorTypeMeta: Record<SensorNode["type"], { label: string; icon: typeof Activity }> = {
  obstruction: { label: "Lixo e obstrução", icon: Trash2 },
  sewage: { label: "Saneamento e esgoto", icon: Droplets },
  "water-level": { label: "Nível da água", icon: Waves },
};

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

function TrendIcon({ trend }: { trend: Trend }) {
  if (trend === "up") return <ArrowUp size={12} />;
  if (trend === "down") return <ArrowDown size={12} />;
  return <ArrowRight size={12} />;
}

export default function SelfCareNetworkDashboard() {
  const risks = useMemo(() => geography.features.map(riskFor), []);
  const riskByCode = useMemo(() => new Map(risks.map((risk) => [risk.code, risk])), [risks]);
  const ranked = useMemo(() => [...risks].sort((left, right) => right.score - left.score), [risks]);
  const sensors = useMemo(() => geography.features.flatMap((feature) => sensorsFor(feature, riskByCode.get(feature.properties.code)!)), [riskByCode]);
  const sensorsById = useMemo(() => new Map(sensors.map((sensor) => [sensor.id, sensor])), [sensors]);
  const [selectedCode, setSelectedCode] = useState(ranked[0].code);
  const [selectedSensorId, setSelectedSensorId] = useState<string | null>(null);
  const [activeRpa, setActiveRpa] = useState<number | null>(null);
  const [diseaseFilter, setDiseaseFilter] = useState<DiseaseFilter>("all");
  const [query, setQuery] = useState("");
  const [theme, setTheme] = useState<Theme>("dark");
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [leftWidth, setLeftWidth] = useState(296);
  const [rightWidth, setRightWidth] = useState(326);

  const selectedRisk = riskByCode.get(selectedCode) ?? ranked[0];
  const neighborhoodSensors = sensors.filter((sensor) => sensor.neighborhoodCode === selectedRisk.code);
  const selectedSensor = (selectedSensorId ? sensorsById.get(selectedSensorId) : undefined) ?? neighborhoodSensors[0];
  const onlineSensors = sensors.filter((sensor) => sensor.connectivity === "online").length;
  const offlineSensors = sensors.filter((sensor) => sensor.connectivity === "offline").length;
  const activeSignals = risks.filter((risk) => risk.signal !== "green").length;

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

  const filteredRanking = ranked.filter((risk) => {
    const normalized = query.trim().toLocaleLowerCase("pt-BR");
    const matchesQuery = !normalized
      || risk.name.toLocaleLowerCase("pt-BR").includes(normalized)
      || `rpa ${risk.rpa}`.includes(normalized);
    const matchesDisease = diseaseFilter === "all" || risk.disease === diseaseFilter;
    return matchesQuery && matchesDisease && (activeRpa === null || risk.rpa === activeRpa);
  });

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

  const SelectedSignalIcon = signalMeta[selectedRisk.signal].icon;
  const SelectedSensorIcon = sensorTypeMeta[selectedSensor.type].icon;

  return (
    <main className="network-app" data-theme={theme}>
      <header className="network-header">
        <div className="network-brand" aria-label="TYDE Rede Bairros Autocuidadores">
          <span className="network-mark"><Activity size={19} /></span>
          <span><strong>TYDE</strong><small>Rede Bairros Autocuidadores</small></span>
        </div>
        <div className="network-header-actions">
          <span className="header-update"><Radio size={13} /> {sensors.length} sensores sincronizados</span>
          <button type="button" className="theme-toggle" onClick={toggleTheme} aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"} title={theme === "dark" ? "Tema claro" : "Tema escuro"}>
            <Sun size={16} className="theme-sun" />
            <Moon size={16} className="theme-moon" />
          </button>
        </div>
      </header>

      <section className="network-kpis" aria-label="Estado geral da rede">
        <article><span><Antenna size={14} /> Sensores instalados</span><strong>{sensors.length}</strong><small>lixo, esgoto e nível</small></article>
        <article><span><Signal size={14} /> Sensores online</span><strong>{onlineSensors}</strong><small>{Math.round((onlineSensors / sensors.length) * 100)}% da malha</small></article>
        <article><span><TriangleAlert size={14} /> Semáforos acionados</span><strong>{activeSignals}</strong><small>laranja, vermelho ou roxo</small></article>
        <article><span><WifiOff size={14} /> Nós sem resposta</span><strong>{offlineSensors}</strong><small>requerem verificação</small></article>
        <article><span><Network size={14} /> Gateways de saúde</span><strong>12</strong><small>Upinhas e USFs</small></article>
      </section>

      <div
        className="network-workspace"
        style={{
          "--left-panel-width": leftCollapsed ? "42px" : `${leftWidth}px`,
          "--right-panel-width": rightCollapsed ? "42px" : `${rightWidth}px`,
        } as CSSProperties}
      >
        <aside className={`priority-panel network-panel ${leftCollapsed ? "is-collapsed" : ""}`} aria-label="Lista de prioridade sanitária">
          {leftCollapsed ? <button type="button" className="collapsed-panel-control" onClick={() => setLeftCollapsed(false)} title="Abrir lista de prioridade" aria-label="Abrir lista de prioridade"><ChevronsRight size={18} /><span>Prioridades</span></button> : <>
          <div className="network-panel-heading"><div><span className="network-eyebrow">Propensão a sinistros</span><h1>Lista de prioridade</h1></div><button type="button" className="panel-collapse-button" onClick={() => setLeftCollapsed(true)} title="Fechar lista de prioridade" aria-label="Fechar lista de prioridade"><ChevronsLeft size={17} /></button></div>
          <label className="network-search"><Search size={14} /><span className="sr-only">Buscar bairro ou RPA</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar bairro ou RPA" /></label>
          <div className="disease-filter" role="group" aria-label="Filtrar por risco sanitário">
            <button className={diseaseFilter === "all" ? "active" : ""} onClick={() => setDiseaseFilter("all")}>Todos</button>
            <button className={diseaseFilter === "arbovirus" ? "active" : ""} onClick={() => setDiseaseFilter("arbovirus")}>Arboviroses</button>
            <button className={diseaseFilter === "leptospirosis" ? "active" : ""} onClick={() => setDiseaseFilter("leptospirosis")}>Leptospirose</button>
            <button className={diseaseFilter === "dda" ? "active" : ""} onClick={() => setDiseaseFilter("dda")}>DDA</button>
          </div>
          <div className="network-rpa-filter" role="group" aria-label="Filtrar por RPA">
            <button className={activeRpa === null ? "active" : ""} onClick={() => setActiveRpa(null)}>Todas</button>
            {[1, 2, 3, 4, 5, 6].map((rpa) => <button key={rpa} className={activeRpa === rpa ? "active" : ""} onClick={() => setActiveRpa(activeRpa === rpa ? null : rpa)}>RPA {rpa}</button>)}
          </div>
          <div className="priority-columns"><span># · Bairro</span><span>Propensão</span></div>
          <div className="priority-list">
            {filteredRanking.map((risk) => {
              const position = ranked.findIndex((item) => item.code === risk.code) + 1;
              const meta = severityMeta[risk.severity];
              return <button key={risk.code} className={selectedCode === risk.code ? "active" : ""} onClick={() => selectNeighborhood(risk.code)}>
                <b>{position}</b><i style={{ background: meta.color }} /><span><strong>{risk.name}</strong><small>RPA {risk.rpa} · Severidade {meta.label.toLowerCase()}</small></span>
                <span className={`priority-trend trend-${risk.trend}`}><TrendIcon trend={risk.trend} /><small>{risk.variation > 0 ? "+" : ""}{risk.variation.toFixed(1)}%</small></span><em>{risk.score}</em>
              </button>;
            })}
          </div>
          <p className="priority-note">Ranking: marcadores 35% · histórico epidemiológico 25% · ameaça climática 20% · condição hidrológica 20%.</p>
          </>}
        </aside>

        <div className={`panel-resizer panel-resizer-left ${leftCollapsed ? "is-hidden" : ""}`} onPointerDown={(event) => startResize("left", event)} role="separator" aria-orientation="vertical" aria-label="Redimensionar lista de prioridade"><GripVertical size={13} /></div>

        <section className="sensor-map-panel network-panel" aria-labelledby="sensor-map-title">
          <div className="sensor-map-header">
            <div><span className="network-eyebrow">Visão integrada</span><h2 id="sensor-map-title">Rede de sensores e Semáforo de Saúde Única</h2></div>
            <div className="map-network-status"><i /><span><strong>{sensors.length} nós</strong><small>atualização contínua</small></span></div>
          </div>
          <InteractiveMap
            collection={mapCollection}
            sensors={sensors}
            selectedCode={selectedCode}
            selectedSensorId={selectedSensor?.id ?? null}
            highlightedRpa={activeRpa}
            theme={theme}
            onSelect={selectNeighborhood}
            onSensorSelect={selectSensor}
          />
          <div className="health-signal-legend" aria-label="Legenda de severidade dos marcadores">
            {(["severe", "moderate", "light"] as Severity[]).map((severity) => <span key={severity}><i style={{ background: severityMeta[severity].color }} />{severityMeta[severity].label}</span>)}
            <b><span className="offline-marker" /> Sensor offline</b>
          </div>
        </section>

        <div className={`panel-resizer panel-resizer-right ${rightCollapsed ? "is-hidden" : ""}`} onPointerDown={(event) => startResize("right", event)} role="separator" aria-orientation="vertical" aria-label="Redimensionar painel de sensores"><GripVertical size={13} /></div>

        <aside className={`sensor-context-panel network-panel ${rightCollapsed ? "is-collapsed" : ""}`} aria-label="Estado do sensor e do bairro selecionado">
          {rightCollapsed ? <button type="button" className="collapsed-panel-control" onClick={() => setRightCollapsed(false)} title="Abrir painel de sensores" aria-label="Abrir painel de sensores"><ChevronsLeft size={18} /><span>Sensores</span></button> : <>
          <section className="street-light-status" style={{ "--signal-color": signalMeta[selectedRisk.signal].color } as CSSProperties}>
            <div className="street-light-heading"><span>Semáforo do bairro</span><span className="rpa-label">RPA {selectedRisk.rpa}</span><button type="button" className="panel-collapse-button" onClick={() => setRightCollapsed(true)} title="Fechar painel de sensores" aria-label="Fechar painel de sensores"><ChevronsRight size={17} /></button></div>
            <div className="street-light-main"><span className={`street-light signal-${selectedRisk.signal}`}><i /><i /><i /><i /></span><div><small>{selectedRisk.name}</small><h2>{signalMeta[selectedRisk.signal].label}</h2><p>{signalMeta[selectedRisk.signal].disease}</p></div></div>
            <div className="street-light-score"><SelectedSignalIcon size={15} /><span>Propensão sanitária</span><strong>{selectedRisk.score}/100</strong></div>
          </section>

          <section className="selected-sensor-card">
            <div className="context-section-title"><span><Radio size={14} /> Nó selecionado</span><span className={`connectivity connectivity-${selectedSensor.connectivity}`}>{selectedSensor.connectivity}</span></div>
            <div className="sensor-identity"><span><SelectedSensorIcon size={17} /></span><div><strong>{selectedSensor.id}</strong><small>{sensorTypeMeta[selectedSensor.type].label}</small></div></div>
            <div className="sensor-reading-grid"><div><span>Leitura</span><strong>{selectedSensor.reading}<small>{selectedSensor.unit}</small></strong></div><div><span>Bateria</span><strong>{selectedSensor.battery}<small>%</small></strong></div><div><span>Último pacote</span><strong>{selectedSensor.lastSeen}</strong></div></div>
            <div className="mesh-path"><Antenna size={13} /><span>Poste local</span><i /><span>Mesh LoRa</span><i /><span>Gateway USF</span></div>
          </section>

          <section className="local-sensor-list">
            <div className="context-section-title"><span><Layers3 size={14} /> Sensores no bairro</span><small>{neighborhoodSensors.length} nós</small></div>
            <div>{neighborhoodSensors.map((sensor) => {
              const Icon = sensorTypeMeta[sensor.type].icon;
              return <button key={sensor.id} className={selectedSensor.id === sensor.id ? "active" : ""} onClick={() => selectSensor(sensor.id)}><i style={{ background: severityMeta[sensor.severity].color }} /><span><Icon size={13} /><strong>{sensorTypeMeta[sensor.type].label}</strong><small>{sensor.id} · {severityMeta[sensor.severity].label}</small></span><b>{sensor.reading}{sensor.unit}</b></button>;
            })}</div>
          </section>

          <section className="trigger-factors">
            <div className="context-section-title"><span><TriangleAlert size={14} /> Gatilhos combinados</span><small>protótipo</small></div>
            {([
              ["Severidade dos marcadores", selectedRisk.markerPressure, Gauge],
              ["Histórico epidemiológico", selectedRisk.epidemiologicalHistory, Activity],
              ["Ameaça climática", selectedRisk.climateThreat, CloudRain],
              ["Condição hidrológica", selectedRisk.hydrologicalCondition, Waves],
            ] as const).map(([label, value, Icon]) => <div className="trigger-row" key={label}><Icon size={12} /><span>{label}</span><div><i style={{ width: `${value}%` }} /></div><strong>{value}</strong></div>)}
          </section>

          <section className="network-governance"><div><Network size={14} /><span><strong>Dados micro + macro</strong><small>Atualização demonstrativa · há 3 min</small></span></div><p>Leituras de rua via ESP32/LoRa cruzadas com APAC, tábua de marés e histórico territorial do e-SUS.</p></section>
          </>}
        </aside>
      </div>

      <div className="network-disclaimer"><BatteryMedium size={12} /> Valores de sensores e propensão são demonstrativos; limites dos bairros são oficiais.</div>
    </main>
  );
}
