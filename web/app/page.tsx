"use client";

import {
  Activity,
  Ambulance,
  ArrowUpRight,
  Clock3,
  Database,
  Flame,
  HeartPulse,
  Info,
  LocateFixed,
  MapPin,
  MapPinned,
  Navigation,
  Radar,
  Search,
  ShieldAlert,
} from "lucide-react";
import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";
import { useMemo, useState } from "react";
import InteractiveMap, {
  featureCenter,
  type MunicipalityCollection,
  type Priority,
  type RouteState,
} from "./components/InteractiveMap";
import epidemiologyJson from "./epidemiology.json";
import PernambucoGeometry from "./pernambuco-municipios.json";

type DiseaseId = "dengue" | "chikungunya";

type DiseaseRecord = {
  week: number;
  year: number;
  weekStartDate: string;
  reportedCasesWeek: number | null;
  estimatedCasesWeek: number | null;
  estimatedCasesMin: number | null;
  estimatedCasesMax: number | null;
  accumulatedNotifications: number | null;
  incidence100k: number | null;
  alertLevel: number | null;
  reproductionNumber: number | null;
  population: number | null;
  modelVersion: string | null;
};

type MunicipalityDatum = {
  code: string;
  name: string;
  diseases: Record<"dengue" | "chikungunya" | "zika", DiseaseRecord | null>;
};

type StateTotal = {
  notified: number;
  probable: number;
  confirmed: number;
  discarded: number;
  severe: number | null;
  incidence100k: number;
};

type EpidemiologySnapshot = {
  meta: {
    generatedAt: string;
    period: { year: number; weekStart: number; weekEnd: number };
    modelVersion: string | null;
    municipalityCount: number;
    failedRequests: number;
    sources: {
      municipalityAlerts: { name: string; url: string; method: string };
      stateTotals: { name: string; url: string; bulletin: string; publishedAt: string; capturedAt: string };
      geography: { name: string; url: string };
    };
  };
  stateTotals: Record<"dengue" | "chikungunya" | "zika", StateTotal>;
  municipalities: MunicipalityDatum[];
};

const snapshot = epidemiologyJson as EpidemiologySnapshot;
const geography = PernambucoGeometry as unknown as FeatureCollection<Polygon | MultiPolygon, { codarea: string }>;

const diseaseOptions: { id: DiseaseId; label: string }[] = [
  { id: "dengue", label: "Dengue" },
  { id: "chikungunya", label: "Chikungunya" },
];

const diseaseLabels: Record<DiseaseId, string> = {
  dengue: "Dengue",
  chikungunya: "Chikungunya",
};

const priorityMeta: Record<Priority, { label: string; action: string }> = {
  critical: { label: "Crítica", action: "Acione resposta local e bloqueio vetorial." },
  moderate: { label: "Moderada", action: "Reforce busca ativa e monitore a evolução." },
  light: { label: "Leve", action: "Mantenha vigilância semanal na rede local." },
  nodata: { label: "Sem dado", action: "Confirme a situação com a regional de saúde." },
};

const alertLevelLabels: Record<number, string> = {
  1: "Verde",
  2: "Amarelo",
  3: "Laranja",
  4: "Vermelho",
};

const emergencyContacts = [
  { label: "SAMU", number: "192", href: "tel:192", icon: Ambulance },
  { label: "Bombeiros", number: "193", href: "tel:193", icon: Flame },
  { label: "Defesa Civil", number: "199", href: "tel:199", icon: ShieldAlert },
  { label: "CIEVS PE", number: "24h", href: "tel:+5581994884267", icon: HeartPulse },
];

function priorityFor(record: DiseaseRecord | null): Priority {
  if (!record?.alertLevel) return "nodata";
  if (record.alertLevel >= 4) return "critical";
  if (record.alertLevel >= 2) return "moderate";
  return "light";
}

function formatInteger(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(value);
}

function formatDecimal(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(value);
}

function formatModelDate(value: string | null) {
  if (!value) return "data indisponível";
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));
}

function priorityWeight(priority: Priority) {
  if (priority === "critical") return 4;
  if (priority === "moderate") return 3;
  if (priority === "light") return 2;
  return 1;
}

export default function TydeCommandCenter() {
  const [disease, setDisease] = useState<DiseaseId>("dengue");
  const [selectedCode, setSelectedCode] = useState("2611606");
  const [query, setQuery] = useState("");
  const [routeRequest, setRouteRequest] = useState(0);
  const [routeMode, setRouteMode] = useState<"geolocation" | "map">("geolocation");
  const [routeState, setRouteState] = useState<RouteState>({ status: "idle" });

  const municipalityByCode = useMemo(
    () => new Map(snapshot.municipalities.map((municipality) => [municipality.code, municipality])),
    [],
  );

  const collection = useMemo<MunicipalityCollection>(() => ({
    type: "FeatureCollection",
    features: geography.features.map((feature) => {
      const code = feature.properties.codarea;
      const municipality = municipalityByCode.get(code);
      const record = municipality?.diseases[disease] ?? null;
      return {
        ...feature,
        properties: {
          code,
          name: municipality?.name ?? `Município ${code}`,
          priority: priorityFor(record),
          incidence100k: record?.incidence100k ?? null,
          accumulatedNotifications: record?.accumulatedNotifications ?? null,
          week: record?.week ?? null,
          alertLevel: record?.alertLevel ?? null,
        },
      };
    }),
  }), [disease, municipalityByCode]);

  const rankedMunicipalities = useMemo(() => snapshot.municipalities
    .map((municipality) => {
      const record = municipality.diseases[disease];
      const priority = priorityFor(record);
      return { municipality, record, priority };
    })
    .sort((left, right) => {
      const priorityDifference = priorityWeight(right.priority) - priorityWeight(left.priority);
      if (priorityDifference !== 0) return priorityDifference;
      return (right.record?.incidence100k ?? -1) - (left.record?.incidence100k ?? -1);
    }), [disease]);

  const visibleMunicipalities = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("pt-BR");
    if (!normalized) return rankedMunicipalities.slice(0, 12);
    return rankedMunicipalities.filter(({ municipality }) => municipality.name.toLocaleLowerCase("pt-BR").includes(normalized)).slice(0, 20);
  }, [query, rankedMunicipalities]);

  const priorityCounts = useMemo(() => rankedMunicipalities.reduce((counts, item) => {
    counts[item.priority] += 1;
    return counts;
  }, { critical: 0, moderate: 0, light: 0, nodata: 0 } as Record<Priority, number>), [rankedMunicipalities]);

  const selectedMunicipality = municipalityByCode.get(selectedCode) ?? municipalityByCode.get("2611606")!;
  const selectedRecord = selectedMunicipality.diseases[disease];
  const selectedPriority = priorityFor(selectedRecord);
  const selectedFeature = collection.features.find((feature) => feature.properties.code === selectedCode);
  const selectedDestination = selectedFeature ? featureCenter(selectedFeature) : null;
  const externalRouteUrl = selectedDestination
    ? `https://www.google.com/maps/dir/?api=1&destination=${selectedDestination[1]},${selectedDestination[0]}`
    : "https://www.google.com/maps";
  const stateTotal = snapshot.stateTotals[disease];

  function selectMunicipality(code: string) {
    setSelectedCode(code);
    setRouteState({ status: "idle" });
  }

  function selectDisease(nextDisease: DiseaseId) {
    setDisease(nextDisease);
    setRouteState({ status: "idle" });
  }

  function routeStatusText() {
    if (routeState.status === "locating") return "Obtendo sua localização…";
    if (routeState.status === "select-origin") return "Clique no mapa para definir a origem.";
    if (routeState.status === "loading") return "Calculando rota…";
    if (routeState.status === "success") return `${formatDecimal(routeState.distanceKm)} km · ${formatInteger(routeState.durationMinutes)} min`;
    if (routeState.status === "error") return routeState.message;
    return null;
  }

  return (
    <main className="ops-app">
      <header className="ops-header">
        <div className="brand-lockup" aria-label="Tyde Comando Epidemiológico">
          <span className="brand-symbol"><Activity size={19} /></span>
          <span><strong>TYDE</strong><small>Comando epidemiológico</small></span>
        </div>

        <div className="header-location">
          <MapPin size={15} />
          <span><small>Território monitorado</small><strong>Pernambuco</strong></span>
        </div>

        <div className="data-badge" title="Dados municipais do InfoDengue e totais estaduais da SES-PE">
          <Database size={14} />
          <span><strong>Dados reais</strong><small>SE {snapshot.meta.period.weekEnd}/2026</small></span>
        </div>
      </header>

      <section className="state-strip" aria-label={`Resumo estadual de ${diseaseLabels[disease]}`}>
        <div><span>Casos prováveis</span><strong>{formatInteger(stateTotal.probable)}</strong></div>
        <div><span>Confirmados</span><strong>{formatInteger(stateTotal.confirmed)}</strong></div>
        <div><span>Incidência / 100 mil</span><strong>{formatDecimal(stateTotal.incidence100k)}</strong></div>
        <a href={snapshot.meta.sources.stateTotals.url} target="_blank" rel="noreferrer">
          SES-PE · 06 jul 2026 <ArrowUpRight size={12} />
        </a>
      </section>

      <div className="ops-workspace">
        <aside className="signals-panel" aria-label="Lista de prioridades">
          <div className="panel-heading">
            <div><span className="eyebrow">Vigilância</span><h1>Prioridades</h1></div>
            <Radar size={18} />
          </div>

          <div className="disease-switch" role="group" aria-label="Doença exibida no mapa">
            {diseaseOptions.map((option) => (
              <button key={option.id} type="button" className={disease === option.id ? "active" : ""} onClick={() => selectDisease(option.id)} aria-pressed={disease === option.id}>
                {option.label}
              </button>
            ))}
          </div>

          <div className="priority-counts" aria-label="Municípios por prioridade">
            <span className="count-critical"><strong>{priorityCounts.critical}</strong>Críticas</span>
            <span className="count-moderate"><strong>{priorityCounts.moderate}</strong>Moderadas</span>
            <span className="count-light"><strong>{priorityCounts.light}</strong>Leves</span>
          </div>

          <label className="municipality-search">
            <Search size={14} />
            <span className="sr-only">Buscar município</span>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar município" />
          </label>

          <div className="municipality-list">
            <div className="list-columns"><span>Município</span><span>Incidência</span></div>
            {visibleMunicipalities.map(({ municipality, record, priority }) => (
              <button key={municipality.code} type="button" className={selectedCode === municipality.code ? "active" : ""} onClick={() => selectMunicipality(municipality.code)}>
                <i className={`region-swatch swatch-${priority}`} />
                <span><strong>{municipality.name}</strong></span>
                <b>{formatDecimal(record?.incidence100k)}</b>
              </button>
            ))}
            {visibleMunicipalities.length === 0 && <p className="empty-list">Nenhum município encontrado.</p>}
          </div>
        </aside>

        <section className="map-shell" aria-labelledby="map-heading">
          <header className="map-shell-header">
            <div><span className="eyebrow">Mapa de alerta</span><h2 id="map-heading">{diseaseLabels[disease]}</h2></div>
            <div className="map-data-date"><Clock3 size={13} /> Modelo {formatModelDate(snapshot.meta.modelVersion)}</div>
          </header>
          <InteractiveMap
            collection={collection}
            selectedCode={selectedCode}
            routeRequest={routeRequest}
            routeMode={routeMode}
            onSelect={selectMunicipality}
            onRouteState={setRouteState}
          />
        </section>

        <aside className="context-panel" aria-label="Detalhes do município selecionado">
          <section className="selected-region">
            <div className="selected-topline">
              <span>Município selecionado</span>
              <span className={`priority-chip chip-${selectedPriority}`}>{priorityMeta[selectedPriority].label}</span>
            </div>
            <h2>{selectedMunicipality.name}</h2>
            <p>Nível InfoDengue: {selectedRecord?.alertLevel ? alertLevelLabels[selectedRecord.alertLevel] : "sem dado"}</p>
          </section>

          <section className="region-metrics" aria-label={`Indicadores de ${selectedMunicipality.name}`}>
            <div><span>Notificações no ano</span><strong>{formatInteger(selectedRecord?.accumulatedNotifications)}</strong></div>
            <div><span>Incidência atual</span><strong>{formatDecimal(selectedRecord?.incidence100k)}</strong><small>/100 mil</small></div>
            <div><span>Rt estimado</span><strong>{formatDecimal(selectedRecord?.reproductionNumber)}</strong></div>
          </section>

          <section className={`recommended-action action-${selectedPriority}`}>
            <span><Info size={15} /></span>
            <div><small>Ação recomendada</small><strong>{priorityMeta[selectedPriority].action}</strong></div>
          </section>

          <section className="route-section">
            <button type="button" className="route-button" onClick={() => { setRouteMode("geolocation"); setRouteRequest((value) => value + 1); }}>
              <LocateFixed size={16} /> Traçar rota
            </button>
            <button type="button" className="manual-origin-button" onClick={() => { setRouteMode("map"); setRouteRequest((value) => value + 1); }} title="Definir origem no mapa" aria-label="Definir origem no mapa"><MapPinned size={16} /></button>
            <a href={externalRouteUrl} target="_blank" rel="noreferrer" title="Abrir navegação externa" aria-label="Abrir navegação externa"><Navigation size={16} /></a>
            {routeStatusText() && <p className={`route-state route-${routeState.status}`} role="status">{routeStatusText()}</p>}
          </section>

          <details className="method-details">
            <summary>Fonte e metodologia</summary>
            <p>Totais estaduais: SES-PE/Sinan. Cores municipais: nível semanal do InfoDengue/Fiocruz.</p>
            <div>
              <a href={snapshot.meta.sources.municipalityAlerts.url} target="_blank" rel="noreferrer">InfoDengue <ArrowUpRight size={11} /></a>
              <a href={snapshot.meta.sources.geography.url} target="_blank" rel="noreferrer">IBGE <ArrowUpRight size={11} /></a>
            </div>
          </details>

          <section className="response-hub" aria-labelledby="hub-title">
            <div className="hub-title"><span className="eyebrow">Resposta</span><h3 id="hub-title">Canais rápidos</h3></div>
            <div className="response-grid">
              {emergencyContacts.map((contact) => {
                const Icon = contact.icon;
                return (
                  <a key={contact.label} href={contact.href} title={contact.label} aria-label={`Ligar para ${contact.label}: ${contact.number}`}>
                    <Icon size={15} /><span>{contact.label}</span><strong>{contact.number}</strong>
                  </a>
                );
              })}
            </div>
          </section>
        </aside>
      </div>
    </main>
  );
}
