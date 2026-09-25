"use client";

import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  CloudRain,
  Database,
  Droplets,
  ExternalLink,
  FileClock,
  Layers3,
  ListFilter,
  MapPinned,
  Moon,
  PlugZap,
  RadioTower,
  RefreshCw,
  Search,
  ShieldCheck,
  SquareTerminal,
  Sun,
  Waves,
  X,
} from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import InteractiveMap, { type NeighborhoodCollection } from "../InteractiveMap";
import type { MonitorEvent } from "./LiveMonitor";
import { NeighborhoodCommand, type NeighborhoodCommandItem } from "./NeighborhoodCommand";
import type { TideSourceDetails } from "./TidePanel";
import { tideAt, type NeighborhoodContext, type NeighborhoodContextDataset, type TideEvent, type TideSnapshot } from "../../../lib/neighborhood-context";
import type { PriorityRankingEntry } from "../../../lib/priority-ranking.js";

const CommunicationPanel = lazy(() => import("./CommunicationPanel").then((module) => ({ default: module.CommunicationPanel })));
const LiveMonitor = lazy(() => import("./LiveMonitor").then((module) => ({ default: module.LiveMonitor })));
const TidePanel = lazy(() => import("./TidePanel").then((module) => ({ default: module.TidePanel })));

export type TydeV2Theme = "light" | "dark";
export type TydeV2Indicator = "priority" | "sanitation" | "rainfall" | "epidemiology" | "tide";

type SourceRefreshResult = {
  id: string;
  available: boolean;
  status: number | null;
};

export type TydeV2Props = {
  contextData: NeighborhoodContextDataset;
  geography: NeighborhoodCollection;
  priorityRanking: PriorityRankingEntry[];
  tideSnapshot: TideSnapshot | null;
  tideEvents: TideEvent[];
  tideSource: TideSourceDetails;
  initialSelectedCode?: string;
  initialTheme?: TydeV2Theme;
  onVersionChange?: (version: "v1" | "v2") => void;
};

const INDICATORS: Array<{ id: TydeV2Indicator; label: string; railLabel: string; icon: typeof Activity; description: string }> = [
  { id: "priority", label: "Prioridade de atenção", railLabel: "Prioridade", icon: ShieldCheck, description: "Síntese relativa para ordenar a atenção" },
  { id: "sanitation", label: "Cobertura de saneamento", railLabel: "Saneamento", icon: Droplets, description: "Água, esgoto e coleta domiciliar" },
  { id: "rainfall", label: "Chuva acumulada em 24 h", railLabel: "Chuva", icon: CloudRain, description: "Snapshot interpolado entre estações" },
  { id: "epidemiology", label: "Histórico epidemiológico", railLabel: "Histórico", icon: Activity, description: "Registros agregados de 2021 a 2025" },
  { id: "tide", label: "Tábua de maré", railLabel: "Maré", icon: Waves, description: "Referência municipal do Porto do Recife" },
];

const INDICATOR_LEGENDS: Record<TydeV2Indicator, [string, string, string]> = {
  priority: ["Acompanhamento", "Atenção", "Prioritária"],
  sanitation: ["Alta", "Intermediária", "Baixa"],
  rainfall: ["< 10 mm", "10–29,9 mm", "≥ 30 mm"],
  epidemiology: ["Pressão baixa", "Intermediária", "Alta"],
  tide: ["Maré baixa", "Intermediária", "Maré alta"],
};

function formatNumber(value: number, digits = 0) {
  return new Intl.NumberFormat("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date(value));
}

function isStale(value: string) {
  const age = Date.now() - Date.parse(value);
  return !Number.isFinite(age) || age > 86_400_000;
}

function trendLabel(trend: TideSnapshot["trend"] | undefined) {
  if (trend === "rising") return "enchendo";
  if (trend === "falling") return "vazando";
  return "na virada";
}

function tideBandFor(snapshot: TideSnapshot | null) {
  if (!snapshot) return "stable" as const;
  if (snapshot.heightMeters >= 2) return "critical" as const;
  if (snapshot.heightMeters >= 1) return "watch" as const;
  return "stable" as const;
}

function priorityLabel(priority: PriorityRankingEntry | undefined) {
  if (!priority) return "Sem classificação";
  if (priority.level === "top20") return "Atenção prioritária";
  if (priority.level === "next30") return "Atenção intermediária";
  return "Acompanhamento";
}

function priorityTone(priority: PriorityRankingEntry | undefined) {
  if (!priority) return "neutral";
  if (priority.level === "top20") return "critical";
  if (priority.level === "next30") return "watch";
  return "stable";
}

function buildActions(selected: NeighborhoodContext, priority: PriorityRankingEntry | undefined) {
  const actions: Array<{ title: string; body: string }> = [];
  if (priority?.level === "top20") actions.push({ title: "Incluir na próxima rodada de campo", body: "Confirmar as condições locais antes de direcionar equipe e rota." });
  if (selected.sanitation.index < 75) actions.push({ title: "Validar infraestrutura sanitária", body: "Conferir água, esgoto e coleta com a equipe territorial." });
  else if (selected.sanitation.index < 90) actions.push({ title: "Revisar ocorrências de saneamento", body: "Priorizar endereços com cobertura incompleta ou chamados recorrentes." });
  if (selected.rainfall.rainfall24hMm >= 20) actions.push({ title: "Checar pontos de alagamento", body: "Cruzar o acumulado com registros de campo e condição hidrológica." });
  if (selected.epidemiology.annualAverageRecordsPer100k >= 800) actions.push({ title: "Reforçar vigilância ativa", body: "Revisar busca ativa e comunicação preventiva no território." });
  if (!actions.length) actions.push({ title: "Manter acompanhamento", body: "Registrar a próxima atualização e observar mudança nos indicadores." });
  return actions.slice(0, 2);
}

export function TydeV2({
  contextData,
  geography,
  priorityRanking,
  tideSnapshot,
  tideEvents,
  tideSource,
  initialSelectedCode,
  initialTheme = "light",
  onVersionChange,
}: TydeV2Props) {
  const sortedNeighborhoods = useMemo(
    () => [...contextData.neighborhoods].sort((left, right) => left.name.localeCompare(right.name, "pt-BR")),
    [contextData.neighborhoods],
  );
  const byCode = useMemo(() => new Map(contextData.neighborhoods.map((item) => [item.code, item])), [contextData.neighborhoods]);
  const priorityByCode = useMemo(() => new Map(priorityRanking.map((item) => [item.code, item])), [priorityRanking]);
  const rpaByCode = useMemo(() => new Map(geography.features.map((item) => [item.properties.code, item.properties.rpa])), [geography.features]);
  const defaultCode = initialSelectedCode ?? priorityRanking[0]?.code ?? sortedNeighborhoods[0]?.code ?? "";
  const [selectedCode, setSelectedCode] = useState(defaultCode);
  const [theme, setTheme] = useState<TydeV2Theme>(initialTheme);
  const [indicator, setIndicator] = useState<TydeV2Indicator>("priority");
  const [query, setQuery] = useState("");
  const [queueOpen, setQueueOpen] = useState(true);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [communicationOpen, setCommunicationOpen] = useState(false);
  const [monitorOpen, setMonitorOpen] = useState(false);
  const [tideOpen, setTideOpen] = useState(false);
  const [currentTide, setCurrentTide] = useState(tideSnapshot);
  const [refreshStatus, setRefreshStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [sourceChecks, setSourceChecks] = useState<SourceRefreshResult[]>([]);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [monitorEvents, setMonitorEvents] = useState<MonitorEvent[]>(() => [
    ...priorityRanking.slice(0, 6).map((item) => ({
      id: `snapshot-${item.code}`,
      time: contextData.metadata.generatedAt,
      region: item.name,
      message: `Status atualizado em: ${item.name}. Prioridade #${item.position}, índice ${item.priorityScore}/100.`,
    })),
  ]);

  useEffect(() => {
    function updateTide() {
      setCurrentTide(tideAt(new Date().toISOString(), tideEvents));
    }
    const initialUpdate = window.setTimeout(updateTide, 0);
    const interval = window.setInterval(updateTide, 300_000);
    return () => {
      window.clearTimeout(initialUpdate);
      window.clearInterval(interval);
    };
  }, [tideEvents]);

  const selected = byCode.get(selectedCode) ?? sortedNeighborhoods[0];
  const selectedPriority = selected ? priorityByCode.get(selected.code) : undefined;
  const rainfallStale = selected ? isStale(selected.rainfall.observedAt) : true;
  const indicatorMeta = INDICATORS.find((item) => item.id === indicator) ?? INDICATORS[0];
  const actions = selected ? buildActions(selected, selectedPriority) : [];
  const filteredRanking = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("pt-BR");
    return normalized
      ? priorityRanking.filter((item) => item.name.toLocaleLowerCase("pt-BR").includes(normalized))
      : priorityRanking;
  }, [priorityRanking, query]);
  const neighborhoodCommands = useMemo<NeighborhoodCommandItem[]>(() => sortedNeighborhoods.map((item) => {
    const priority = priorityByCode.get(item.code);
    return {
      code: item.code,
      name: item.name,
      rpa: rpaByCode.get(item.code),
      priorityPosition: priority?.position,
      priorityScore: priority?.priorityScore,
    };
  }), [priorityByCode, rpaByCode, sortedNeighborhoods]);

  function selectNeighborhood(code: string, origin: "busca" | "mapa" | "ranking" = "mapa") {
    if (code === selectedCode) return;
    const next = byCode.get(code);
    if (!next) return;
    const priority = priorityByCode.get(code);
    setSelectedCode(code);
    setMonitorEvents((current) => [{
      id: `territory-${Date.now()}`,
      time: new Date().toISOString(),
      region: next.name,
      message: `Status atualizado em: ${next.name}. Seleção pela ${origin}; prioridade #${priority?.position ?? "—"}, índice ${priority?.priorityScore ?? "—"}/100.`,
    }, ...current].slice(0, 40));
  }

  const mapCollection = useMemo(() => ({
    ...geography,
    features: geography.features.map((feature) => {
      const context = byCode.get(feature.properties.code);
      if (!context) return feature;
      const priority = priorityByCode.get(context.code);
      return {
        ...feature,
        properties: {
          ...feature.properties,
          sanitationIndex: context.sanitation.index,
          rainfall24hMm: context.rainfall.rainfall24hMm,
          tideHeightMeters: tideSnapshot?.heightMeters ?? 0,
          epidemiologyRecords: context.epidemiology.totalRecords,
          epidemiologyPeriod: `${context.epidemiology.period.startYear}–${context.epidemiology.period.endYear}`,
          coverageBand: context.sanitation.index >= 90 ? "high" : context.sanitation.index >= 75 ? "intermediate" : "low",
          priorityBand: priority?.level === "top20" ? "critical" : priority?.level === "next30" ? "watch" : "stable",
          rainfallBand: context.rainfall.rainfall24hMm >= 30 ? "critical" : context.rainfall.rainfall24hMm >= 10 ? "watch" : "stable",
          epidemiologyBand: (priority?.components.epidemiology ?? 0) >= 66 ? "critical" : (priority?.components.epidemiology ?? 0) >= 33 ? "watch" : "stable",
        },
      };
    }),
  }) as NeighborhoodCollection, [byCode, geography, priorityByCode, tideSnapshot?.heightMeters]);

  if (!selected) return null;

  const activeSources = [
    { id: "sanitation", label: "Saneamento", meta: "Bairro · Censo 2022 · em cache", url: contextData.metadata.sources.sanitation.url },
    { id: "rainfall", label: "Chuva", meta: "Estações → bairro · snapshot", url: contextData.metadata.sources.rainfall.url },
    { id: "epidemiology", label: "Epidemiologia", meta: "Bairro · 2021–2025 · histórico", url: contextData.metadata.sources.epidemiology.url },
    { id: "tide", label: "Maré", meta: `${tideSource.station} · previsão anual`, url: tideSource.url },
  ];
  const plannedSources = [
    { id: "river-level", label: "APAC · nível dos rios", meta: "Condição hidrológica · integração mapeada", url: "https://geoportal.apac.pe.gov.br/server/rest/services/SIRH/mon_nivel_rios_pe/MapServer" },
    { id: "cemaden", label: "CEMADEN · estações", meta: "Chuva e hidrologia · integração mapeada", url: "https://mapainterativo.cemaden.gov.br/" },
    { id: "civil-defense", label: "Defesa Civil do Recife", meta: "Solicitações do dia · atraso de até 15 min", url: "https://dados.recife.pe.gov.br/api/3/action/package_show?id=demandas-dos-cidadaos-e-servicos-dados-vivos-recife" },
  ];

  async function refreshSources(sourceIds?: string[]) {
    if (refreshStatus === "loading") return;
    setRefreshStatus("loading");
    try {
      const response = await fetch("/api/sources/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceIds }),
      });
      if (!response.ok) throw new Error("source refresh failed");
      const payload = await response.json() as { checkedAt: string; sources: SourceRefreshResult[] };
      setSourceChecks((current) => {
        const merged = new Map(current.map((source) => [source.id, source]));
        payload.sources.forEach((source) => merged.set(source.id, source));
        return [...merged.values()];
      });
      setLastCheckedAt(payload.checkedAt);
      setRefreshStatus("success");
      window.setTimeout(() => setRefreshStatus("idle"), 5_000);
    } catch {
      setRefreshStatus("error");
      window.setTimeout(() => setRefreshStatus("idle"), 5_000);
    }
  }

  function sourceAvailability(id: string) {
    return sourceChecks.find((source) => source.id === id);
  }

  return (
    <main className={`tyde-v2 ${theme === "dark" ? "is-dark" : "is-light"}`} data-testid="tyde-v2" data-theme={theme}>
      <header className="v2-commandbar">
        <div className="v2-brand" aria-label="Tyde, inteligência territorial">
          <span className="v2-brand-image" aria-hidden="true" />
          <span>Operação Recife</span>
        </div>
        <div className="v2-city-title">
          <span>Recife · 94 bairros mapeados</span>
          <h1>Decisão territorial</h1>
        </div>
        <NeighborhoodCommand items={neighborhoodCommands} selectedCode={selected.code} onSelect={(code) => selectNeighborhood(code, "busca")} />
        <button type="button" className={`v2-data-health ${rainfallStale ? "stale" : "fresh"}`} onClick={() => { setSourcesOpen(true); setCommunicationOpen(false); setMonitorOpen(false); setTideOpen(false); }} aria-label="Abrir qualidade e fontes dos dados">
          {rainfallStale ? <FileClock size={16} /> : <CheckCircle2 size={16} />}
          <span className="v2-health-copy"><strong>{rainfallStale ? "A chuva está desatualizada" : "Fontes atualizadas"}</strong><small>{formatDate(selected.rainfall.observedAt)}</small></span>
          {rainfallStale ? <span className="sr-only">O último snapshot disponível não deve ser tratado como tempo real.</span> : null}
        </button>
        <div className="v2-command-actions">
          <button type="button" className="v2-square-button" onClick={() => refreshSources()} disabled={refreshStatus === "loading"} aria-label="Atualizar todas as fontes" title="Atualizar todas as fontes" data-testid="v2-refresh-sources"><RefreshCw size={18} className={refreshStatus === "loading" ? "is-spinning" : ""} /></button>
          <button type="button" className="v2-square-button" onClick={() => setTheme(theme === "light" ? "dark" : "light")} aria-label={`Ativar tema ${theme === "light" ? "escuro" : "claro"}`} title={`Tema ${theme === "light" ? "escuro" : "claro"}`} data-testid="v2-theme-toggle">{theme === "light" ? <Moon size={18} /> : <Sun size={18} />}</button>
          {onVersionChange ? <button type="button" className="v2-classic-button" onClick={() => onVersionChange("v1")} data-testid="v2-version-switch"><ArrowLeft size={15} /> V1 clássica</button> : null}
        </div>
      </header>

      <div className="v2-situation-room">
        <nav className="v2-mode-rail" aria-label="Indicador exibido no mapa">
          <span className="v2-rail-caption">Camadas</span>
          {INDICATORS.map((item) => {
            const Icon = item.icon;
            return <button key={item.id} type="button" className={indicator === item.id ? "active" : ""} data-indicator={item.id} onClick={() => setIndicator(item.id)} aria-pressed={indicator === item.id} title={item.label} data-testid={`v2-indicator-${item.id}`}><Icon size={19} /><span>{item.railLabel}</span></button>;
          })}
          <button type="button" className={`v2-rail-monitor ${monitorOpen ? "active" : ""}`} onClick={() => { setMonitorOpen((current) => !current); setCommunicationOpen(false); setTideOpen(false); setQueueOpen(false); }} aria-pressed={monitorOpen} title="Monitor territorial"><SquareTerminal size={19} /><span>Monitor</span></button>
          <button type="button" className={`v2-rail-communication ${communicationOpen ? "active" : ""}`} onClick={() => { setCommunicationOpen((current) => !current); setMonitorOpen(false); setTideOpen(false); setQueueOpen(false); }} aria-pressed={communicationOpen} title="Comunicação operacional"><RadioTower size={19} /><span>Comunicação</span></button>
          <button type="button" className="v2-rail-source" onClick={() => { setSourcesOpen(true); setCommunicationOpen(false); setMonitorOpen(false); setTideOpen(false); }} aria-label="Abrir conexões, fontes e limitações" title="Conexões de dados"><Database size={19} /><span>Fontes</span></button>
        </nav>

        <section className="v2-map-stage" aria-label="Mapa operacional do Recife">
          <InteractiveMap collection={mapCollection} selectedCode={selected.code} theme={theme} onSelect={(code) => selectNeighborhood(code, "mapa")} mode={indicator} tideBand={tideBandFor(currentTide)} tideHeightMeters={currentTide?.heightMeters} />

          <div className="v2-map-readout">
            <span>{indicatorMeta.description}</span>
            <h2>{indicatorMeta.label}</h2>
            <div className="v2-map-legend" aria-label={`Legenda de ${indicatorMeta.label}`}>
              <span><i className="stable" />{INDICATOR_LEGENDS[indicator][0]}</span>
              <span><i className="watch" />{INDICATOR_LEGENDS[indicator][1]}</span>
              <span><i className="critical" />{INDICATOR_LEGENDS[indicator][2]}</span>
            </div>
            {indicator === "tide" ? <button type="button" className="v2-open-tide" onClick={() => { setTideOpen(true); setQueueOpen(false); setCommunicationOpen(false); setMonitorOpen(false); }}><Waves size={13} /> Abrir tábua completa</button> : null}
          </div>

          <button type="button" className={`v2-queue-trigger ${queueOpen ? "is-open" : ""}`} onClick={() => { setQueueOpen(!queueOpen); setCommunicationOpen(false); setMonitorOpen(false); setTideOpen(false); }} aria-expanded={queueOpen} aria-controls="v2-priority-queue"><ListFilter size={17} /><span>Fila de prioridade</span><b>{priorityRanking.length}</b></button>

          <aside id="v2-priority-queue" className={`v2-priority-drawer ${queueOpen ? "is-open" : ""}`} aria-label="Onde agir primeiro" aria-hidden={!queueOpen}>
            <header><div><span>Triagem operacional</span><h2>Onde agir primeiro</h2></div><button type="button" onClick={() => setQueueOpen(false)} aria-label="Fechar fila de prioridade"><X size={17} /></button></header>
            <label className="v2-queue-search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar no ranking" aria-label="Buscar bairro no ranking" data-testid="v2-ranking-search" /></label>
            <div className="v2-queue-list" role="list">
              {filteredRanking.map((item) => <button type="button" key={item.code} className={item.code === selected.code ? "active" : ""} onClick={() => selectNeighborhood(item.code, "ranking")} aria-pressed={item.code === selected.code} data-testid={`v2-ranking-item-${item.code}`}><b>{String(item.position).padStart(2, "0")}</b><span><strong>{item.name}</strong><small>Saneamento {formatNumber(item.sanitationIndex)}% · chuva {formatNumber(item.rainfall24hMm, 1)} mm</small></span><em>{item.priorityScore}</em></button>)}
              {!filteredRanking.length ? <p className="v2-empty">Nenhum bairro encontrado.</p> : null}
            </div>
            <p className="v2-queue-note"><AlertTriangle size={13} /> Triagem relativa e provisória. Não é alerta oficial.</p>
          </aside>

          <Suspense fallback={null}>
            {communicationOpen ? <CommunicationPanel open neighborhoods={sortedNeighborhoods} defaultNeighborhood={selected.name} onClose={() => setCommunicationOpen(false)} /> : null}
            {monitorOpen ? <LiveMonitor events={monitorEvents} generatedAt={contextData.metadata.generatedAt} sourceRefreshPending={refreshStatus === "loading"} onRefreshSources={() => refreshSources()} onClose={() => setMonitorOpen(false)} /> : null}
            {tideOpen ? <TidePanel snapshot={currentTide} events={tideEvents} source={tideSource} onClose={() => setTideOpen(false)} /> : null}
          </Suspense>
        </section>

        <section className="v2-decision-dock" aria-label={`Por que priorizar ${selected.name}`} aria-live="polite">
          <div className="v2-territory-identity">
            <span className={`v2-score ${priorityTone(selectedPriority)}`}>{selectedPriority?.priorityScore ?? "—"}</span>
            <div><small>Por que priorizar</small><h2>{selected.name}</h2><p>{priorityLabel(selectedPriority)} · #{selectedPriority?.position ?? "—"} de {priorityRanking.length}</p></div>
          </div>
          <div className="v2-dock-metrics">
            <div className="v2-metric-item is-sanitation"><span className="v2-metric-icon"><Droplets size={15} /></span><span className="v2-metric-copy"><small>Saneamento</small><strong>{formatNumber(selected.sanitation.index, 1)}<em>%</em></strong></span></div>
            <div className="v2-metric-item is-rainfall"><span className="v2-metric-icon"><CloudRain size={15} /></span><span className="v2-metric-copy"><small>Chuva em 24 h</small><strong>{formatNumber(selected.rainfall.rainfall24hMm, 1)} <em>mm</em></strong></span></div>
            <div className="v2-metric-item is-epidemiology"><span className="v2-metric-icon"><Activity size={15} /></span><span className="v2-metric-copy"><small>Histórico epidemiológico</small><strong>{formatNumber(selected.epidemiology.totalRecords)}</strong></span></div>
            <button type="button" className="v2-metric-item v2-tide-shortcut" onClick={() => { setTideOpen(true); setQueueOpen(false); setCommunicationOpen(false); setMonitorOpen(false); }} aria-label="Abrir tábua de maré"><span className="v2-metric-icon"><Waves size={15} /></span><span className="v2-metric-copy"><small>Maré de referência</small><strong>{currentTide ? `${formatNumber(currentTide.heightMeters, 2)} m` : "N/D"}</strong><em>{currentTide ? trendLabel(currentTide.trend) : "Ver tábua"}</em></span><ArrowUpRight size={13} /></button>
          </div>
          <div className="v2-next-actions">
            <span className="v2-action-symbol"><MapPinned size={16} /></span>
            <div><small>Próximos passos orientativos</small><strong>{actions[0]?.title}</strong><p>{actions[0]?.body}</p></div>
            {actions.length > 1 ? <b>+{actions.length - 1}</b> : null}
          </div>
          <button type="button" className="v2-context-button" onClick={() => { setSourcesOpen(true); setTideOpen(false); setMonitorOpen(false); setCommunicationOpen(false); }}><Layers3 size={16} /><span><strong>Contexto e qualidade</strong><small>{tideSource.station} · metodologia {contextData.metadata.methodologyVersion}</small></span><ArrowUpRight size={15} /></button>
        </section>
      </div>

      {sourcesOpen ? <div className="v2-provenance-layer">
        <button type="button" className="v2-provenance-backdrop" onClick={() => setSourcesOpen(false)} aria-label="Fechar fontes e limitações" />
        <aside className="v2-provenance-sheet" aria-label="Conexões, fontes, qualidade e limitações" data-testid="v2-sources-sheet">
          <header><div><span>Integrações</span><h2>Conexões de dados</h2></div><div className="v2-sheet-actions"><button type="button" className="v2-sheet-refresh" onClick={() => refreshSources()} disabled={refreshStatus === "loading"} aria-label="Atualizar todas as fontes"><RefreshCw size={16} className={refreshStatus === "loading" ? "is-spinning" : ""} /><span>Testar todas</span></button><button type="button" onClick={() => setSourcesOpen(false)} aria-label="Fechar fontes"><X size={18} /></button></div></header>
          <div className="v2-deploy-note"><Database size={17} /><div><strong>Como funciona no deploy</strong><p>O Vercel entrega o último JSON versionado. Os botões abaixo testam a conexão pública no servidor; para incorporar novos valores, o pipeline ainda precisa executar <code>data:sync</code> e publicar um novo ciclo.</p></div></div>
          <div className="v2-snapshot-warning"><FileClock size={18} /><div><strong>A chuva está desatualizada</strong><p>O último snapshot disponível não deve ser tratado como tempo real. Observação mais recente: {formatDate(selected.rainfall.observedAt)}.</p></div></div>
          {lastCheckedAt ? <p className="v2-source-check-time">Disponibilidade verificada em {formatDate(lastCheckedAt)}. Os indicadores mantêm o último ciclo processado.</p> : null}
          <section><span className="v2-source-title">Conectores do ciclo atual</span>{activeSources.map((source) => { const check = sourceAvailability(source.id); return <div className="v2-source-row" key={source.label}><a href={source.url} target="_blank" rel="noreferrer"><span><strong>{source.label}</strong><small>{source.meta}</small></span><ExternalLink size={13} /></a><span className={`v2-source-state ${check ? (check.available ? "available" : "unavailable") : "unchecked"}`}><i />{check ? (check.available ? "Disponível" : "Sem resposta") : "Não verificada"}</span><button type="button" onClick={() => refreshSources([source.id])} disabled={refreshStatus === "loading"}><PlugZap size={13} /> Testar</button></div>; })}</section>
          <section><span className="v2-source-title">Conectores preparados</span>{plannedSources.map((source) => { const check = sourceAvailability(source.id); return <div className="v2-source-row" key={source.label}><a href={source.url} target="_blank" rel="noreferrer"><span><strong>{source.label}</strong><small>{source.meta}</small></span><ExternalLink size={13} /></a><span className={`v2-source-state ${check ? (check.available ? "available" : "unavailable") : "unchecked"}`}><i />{check ? (check.available ? "Disponível" : "Sem resposta") : "Não verificada"}</span><button type="button" onClick={() => refreshSources([source.id])} disabled={refreshStatus === "loading"}><PlugZap size={13} /> Testar</button></div>; })}</section>
          <div className="v2-method-note"><MapPinned size={16} /><p>O ranking atual usa 50% déficit de saneamento, 30% chuva em 24 h e 20% histórico epidemiológico. Maré é contexto municipal e não altera sozinha a ordem. A condição hidrológica entrará quando a integração da APAC for operacional.</p></div>
          <p className="v2-data-gap">Lacuna documentada: {selected.epidemiology.dataGaps[0] ?? "nenhuma nesta base"}</p>
        </aside>
      </div> : null}
      <div className={`v2-refresh-feedback ${refreshStatus}`} role="status" aria-live="polite">
        <span>{refreshStatus === "loading" ? "Consultando as fontes oficiais…" : null}
          {refreshStatus === "success" ? `${sourceChecks.filter((source) => source.available).length} de ${sourceChecks.length} fontes responderam. Dados exibidos permanecem no último ciclo processado.` : null}
          {refreshStatus === "error" ? "Não foi possível consultar as fontes agora. Tente novamente." : null}</span>
        {refreshStatus !== "idle" ? <button type="button" onClick={() => setRefreshStatus("idle")} aria-label="Fechar aviso de atualização"><X size={15} /></button> : null}
      </div>
    </main>
  );
}

export default TydeV2;
