"use client";

import Link from "next/link";
import {
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  CloudRain,
  Database,
  Droplets,
  ExternalLink,
  FileText,
  GripVertical,
  History,
  Info,
  ListOrdered,
  MapPin,
  Moon,
  Radio,
  Sun,
  Waves,
} from "lucide-react";
import { type CSSProperties, type PointerEvent as ReactPointerEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import InteractiveMap, { type NeighborhoodCollection } from "./components/InteractiveMap";
import { PriorityRanking } from "./components/PriorityRanking";
import { TydeV2 } from "./components/v2/TydeV2";
import { track } from "../lib/analytics/client";
import "./components/v2/TydeV2.css";
import NeighborhoodContextJson from "./neighborhood-context.json";
import RecifeGeometry from "./recife-neighborhoods-map.json";
import DistrictGeometry from "./recife-districts-map.json";
import TideLatestJson from "./tide-latest.json";
import {
  coverageBandFor,
  tideAt,
  type CoverageBand,
  type NeighborhoodContextDataset,
  type TideDataset,
} from "../lib/neighborhood-context";
import { buildPriorityRanking } from "../lib/priority-ranking.js";
import { aggregateDistricts, type DistrictDefinition } from "../lib/district-context";

type Theme = "dark" | "light";
type RightPanelView = "ranking" | "details";
type AppVersion = "v1" | "v2";

const initialContextData = NeighborhoodContextJson as unknown as NeighborhoodContextDataset;
const tideData = TideLatestJson as unknown as TideDataset;
const geography = RecifeGeometry as unknown as NeighborhoodCollection;
const districtGeography = DistrictGeometry as unknown as NeighborhoodCollection;
const districtDefinitions = DistrictGeometry.features.map((item) => item.properties) as DistrictDefinition[];
const areaByNeighborhood = new Map(geography.features.map((item) => [item.properties.code, item.properties.areaKm2]));
const defaultNeighborhood = initialContextData.neighborhoods.find((item) => item.name === "Boa Viagem")
  ?? initialContextData.neighborhoods[0];

const coverageMeta: Record<CoverageBand, { label: string; range: string; color: string }> = {
  high: { label: "Cobertura alta", range: "≥ 90%", color: "#05953f" },
  intermediate: { label: "Cobertura intermediária", range: "75–89,9%", color: "#e0a207" },
  low: { label: "Cobertura baixa", range: "< 75%", color: "#e01f26" },
};

function formatNumber(value: number, digits = 1) {
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function formatInteger(value: number) {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(value);
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(value));
}

function tideTrendLabel(trend: "rising" | "falling" | "turning" | undefined) {
  if (trend === "rising") return "maré enchendo";
  if (trend === "falling") return "maré vazando";
  return "próxima da virada";
}

export default function NeighborhoodIndicatorsDashboard() {
  const rainfallRequests = useRef(new Set<AbortController>());
  const [contextData, setContextData] = useState(initialContextData);
  const [appVersion, setAppVersion] = useState<AppVersion>("v2");
  const [selectedCode, setSelectedCode] = useState(defaultNeighborhood.code);
  const [mapSelectedCode, setMapSelectedCode] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme>("dark");
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [rightPanelView, setRightPanelView] = useState<RightPanelView>("ranking");
  const [leftWidth, setLeftWidth] = useState(286);
  const [rightWidth, setRightWidth] = useState(382);
  const priorityRanking = useMemo(() => buildPriorityRanking(contextData.neighborhoods), [contextData]);
  const districtContextData = useMemo(() => aggregateDistricts(contextData, districtDefinitions, areaByNeighborhood), [contextData]);
  const districtPriorityRanking = useMemo(() => buildPriorityRanking(districtContextData.neighborhoods), [districtContextData]);
  const priorityByCode = useMemo(() => new Map(priorityRanking.map((item) => [item.code, item])), [priorityRanking]);
  const tideSnapshot = tideAt(new Date().toISOString(), tideData.events);

  const refreshData = useCallback(async (force = false, trigger: "scheduled" | "visibility_resume" = "scheduled") => {
    const controller = new AbortController();
    let updated = false;
    rainfallRequests.current.add(controller);
    try {
      const response = await fetch(`/api/live/rainfall${force ? "?refresh=1" : ""}`, { cache: "no-store", signal: controller.signal });
      if (!response.ok) return false;
      const live = await response.json() as {
        stationCount: number;
        rainfalls: Record<string, NeighborhoodContextDataset["neighborhoods"][number]["rainfall"]>;
      };
      if (controller.signal.aborted || !live.rainfalls || initialContextData.neighborhoods.some((item) => !live.rainfalls[item.code])) return false;
      setContextData((current) => ({
        ...current,
        metadata: {
          ...current.metadata,
          sources: { ...current.metadata.sources, rainfall: { ...current.metadata.sources.rainfall, stationCount: live.stationCount } },
        },
        neighborhoods: current.neighborhoods.map((item) => {
          const rainfall = live.rainfalls[item.code];
          return Date.parse(rainfall.observedAt) >= Date.parse(item.rainfall.observedAt)
            ? { ...item, rainfall }
            : item;
        }),
      }));
      updated = true;
      return true;
    } catch {
      return false;
    } finally {
      rainfallRequests.current.delete(controller);
      if (!force && !controller.signal.aborted) track("source_refresh_result", {
        feature_id: "data_sources", trigger, source_id: "rainfall", outcome: updated ? "success" : "failure", freshness_bucket: "unknown",
      });
    }
  }, []);

  useEffect(() => {
    const requests = rainfallRequests.current;
    const initialUpdate = window.setTimeout(() => { void refreshData(); }, 0);
    const interval = window.setInterval(() => { void refreshData(); }, 5 * 60_000);
    const onVisibilityChange = () => { if (document.visibilityState === "visible") void refreshData(false, "visibility_resume"); };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearTimeout(initialUpdate);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      for (const controller of requests) controller.abort();
      requests.clear();
    };
  }, [refreshData]);

  const neighborhoodOptions = useMemo(
    () => [...contextData.neighborhoods].sort((left, right) => left.name.localeCompare(right.name, "pt-BR")),
    [contextData],
  );
  const neighborhoodByCode = useMemo(
    () => new Map(contextData.neighborhoods.map((item) => [item.code, item])),
    [contextData],
  );
  const selected = neighborhoodByCode.get(selectedCode) ?? defaultNeighborhood;
  const selectedPriority = priorityByCode.get(selected.code) ?? priorityRanking[0];

  function selectNeighborhood(code: string) {
    setSelectedCode(code);
    setMapSelectedCode(code);
  }

  const mapCollection = useMemo(() => ({
    ...geography,
    features: geography.features.map((feature) => {
      const context = neighborhoodByCode.get(feature.properties.code);
      if (!context) throw new Error(`Indicadores ausentes para o bairro ${feature.properties.name}`);
      return {
        ...feature,
        properties: {
          ...feature.properties,
          sanitationIndex: context.sanitation.index,
          rainfall24hMm: context.rainfall.rainfall24hMm,
          tideHeightMeters: tideSnapshot?.heightMeters ?? tideData.metadata.meanLevelMeters,
          epidemiologyRecords: context.epidemiology.totalRecords,
          epidemiologyPeriod: `${context.epidemiology.period.startYear}–${context.epidemiology.period.endYear}`,
          coverageBand: coverageBandFor(context.sanitation.index),
        },
      };
    }),
  }) as NeighborhoodCollection, [neighborhoodByCode, tideSnapshot?.heightMeters]);

  function toggleTheme() {
    setTheme((currentTheme) => currentTheme === "dark" ? "light" : "dark");
  }

  function startResize(side: "left" | "right", event: ReactPointerEvent<HTMLDivElement>) {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = side === "left" ? leftWidth : rightWidth;
    const move = (moveEvent: PointerEvent) => {
      const delta = side === "left" ? moveEvent.clientX - startX : startX - moveEvent.clientX;
      const nextWidth = Math.max(250, Math.min(470, startWidth + delta));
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

  const period = `${selected.epidemiology.period.startYear}–${selected.epidemiology.period.endYear}`;

  if (appVersion === "v2") {
    return (
      <TydeV2
        contextData={contextData}
        geography={geography}
        priorityRanking={priorityRanking}
        districtContextData={districtContextData}
        districtGeography={districtGeography}
        districtPriorityRanking={districtPriorityRanking}
        tideSnapshot={tideSnapshot}
        tideEvents={tideData.events}
        tideSource={{
          name: tideData.metadata.provider,
          station: tideData.metadata.station,
          url: tideData.metadata.sourceUrl,
          referenceDatum: tideData.metadata.referenceDatum,
          meanLevelMeters: tideData.metadata.meanLevelMeters,
          stationCoordinates: tideData.metadata.stationCoordinates,
        }}
        initialSelectedCode={defaultNeighborhood.code}
        onRefreshData={() => refreshData(true)}
      />
    );
  }

  return (
    <main className="network-app" data-theme={theme}>
      <header className="network-header">
        <span className="header-product">Painel territorial de indicadores</span>
        <div className="network-brand" aria-label="TYDE"><span className="network-logo-image" aria-hidden="true" /></div>
        <div className="network-header-actions">
          <span className="header-update"><Radio size={13} /> 94 bairros · 4 indicadores padronizados</span>
          <button type="button" className="version-toggle" onClick={() => setAppVersion("v2")} aria-label="Abrir a versão operacional V2">V2 operacional</button>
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
        <aside className={`filter-panel network-panel ${leftCollapsed ? "is-collapsed" : ""}`} aria-label="Seleção territorial e metodologia">
          {leftCollapsed ? (
            <button type="button" className="collapsed-panel-control" onClick={() => setLeftCollapsed(false)} title="Abrir seleção" aria-label="Abrir seleção"><ChevronsRight size={18} /><span>Seleção</span></button>
          ) : <>
            <div className="network-panel-heading">
              <div><span className="network-eyebrow">Recife · base por bairro</span><h1>Selecionar território</h1></div>
              <button type="button" className="panel-collapse-button" onClick={() => setLeftCollapsed(true)} title="Fechar seleção" aria-label="Fechar seleção"><ChevronsLeft size={17} /></button>
            </div>
            <div className="territory-selector">
              <label className="filter-field">
                <span>Bairro</span>
                <span className="filter-select">
                  <select value={selected.code} onChange={(event) => selectNeighborhood(event.target.value)}>
                    {neighborhoodOptions.map((item) => <option value={item.code} key={item.code}>{item.name}</option>)}
                  </select>
                  <ChevronDown size={15} />
                </span>
              </label>
              <div className="selection-summary">
                <MapPin size={17} />
                <span><strong>{selected.name}</strong><small>RPA {geography.features.find((item) => item.properties.code === selected.code)?.properties.rpa} · {formatInteger(selected.population2022)} habitantes (2022)</small></span>
              </div>

              <section className="methodology-card" aria-labelledby="methodology-title">
                <div className="methodology-title"><Database size={16} /><h2 id="methodology-title">Ficha completa em todos os bairros</h2></div>
                <ul>
                  <li><span>Índice de saneamento básico</span><b>Bairro · IBGE 2022</b></li>
                  <li><span>Índice pluviométrico</span><b>APAC · interpolado</b></li>
                  <li><span>Altura da maré</span><b>Porto do Recife · CHM</b></li>
                  <li><span>Histórico epidemiológico</span><b>Bairro · {period}</b></li>
                </ul>
              </section>

              <div className="methodology-note"><Info size={15} /><p>As cores do mapa representam somente faixas de cobertura de saneamento. Elas não atribuem doença nem diagnóstico aos bairros.</p></div>
            </div>
          </>}
        </aside>

        <div className={`panel-resizer panel-resizer-left ${leftCollapsed ? "is-hidden" : ""}`} onPointerDown={(event) => startResize("left", event)} role="separator" aria-orientation="vertical" aria-label="Redimensionar seleção"><GripVertical size={13} /></div>

        <div className="map-information-column">
          <section className="sensor-map-panel network-panel" aria-labelledby="context-map-title">
            <div className="sensor-map-header">
              <div><span className="network-eyebrow">Cobertura de saneamento</span><h2 id="context-map-title">Indicadores dos bairros do Recife</h2></div>
              <div className="map-network-status"><i /><span><strong>{selected.name}</strong><small>prioridade relativa #{selectedPriority.position} · índice {selectedPriority.priorityScore}/100</small></span></div>
            </div>
            <InteractiveMap collection={mapCollection} selectedCode={mapSelectedCode} theme={theme} onSelect={selectNeighborhood} onClearSelection={() => setMapSelectedCode(null)} />
            <div className="indicator-legend" aria-label="Legenda do índice de saneamento básico">
              {(["high", "intermediate", "low"] as CoverageBand[]).map((band) => (
                <span key={band}><i style={{ background: coverageMeta[band].color }} />{coverageMeta[band].label} <b>{coverageMeta[band].range}</b></span>
              ))}
            </div>
          </section>

          <section className="network-information" aria-label={`Resumo padronizado de ${selected.name}`}>
            <div className="information-heading">Resumo do bairro selecionado</div>
            <div className="information-grid">
              <article className="information-card"><Droplets size={18} /><span>Índice de saneamento básico</span><strong>{formatNumber(selected.sanitation.index)}%</strong><small>IBGE 2022 · composição Tyde</small></article>
              <article className="information-card"><CloudRain size={18} /><span>Índice pluviométrico</span><strong>{formatNumber(selected.rainfall.rainfall24hMm)} mm</strong><small>acumulado em 24 h · APAC</small></article>
              <article className="information-card"><Waves size={18} /><span>Altura da maré</span><strong>{tideSnapshot ? `${formatNumber(tideSnapshot.heightMeters, 2)} m` : "N/D"}</strong><small>Porto do Recife · mesma referência municipal</small></article>
              <article className="information-card"><History size={18} /><span>Histórico epidemiológico</span><strong>{formatInteger(selected.epidemiology.totalRecords)}</strong><small>registros agregados · {period}</small></article>
            </div>
          </section>
        </div>

        <div className={`panel-resizer panel-resizer-right ${rightCollapsed ? "is-hidden" : ""}`} onPointerDown={(event) => startResize("right", event)} role="separator" aria-orientation="vertical" aria-label="Redimensionar painel de prioridades"><GripVertical size={13} /></div>

        <aside className={`context-panel priority-panel network-panel ${rightCollapsed ? "is-collapsed" : ""}`} aria-label={`Prioridades e ficha padronizada de ${selected.name}`}>
          {rightCollapsed ? (
            <button type="button" className="collapsed-panel-control" onClick={() => setRightCollapsed(false)} title="Abrir prioridades" aria-label="Abrir prioridades"><ChevronsLeft size={18} /><span>Prioridades</span></button>
          ) : <>
            <div className="network-panel-heading">
              <div>
                <span className="network-eyebrow">{rightPanelView === "ranking" ? "Triagem operacional" : "Bairro selecionado"}</span>
                <h2>{rightPanelView === "ranking" ? "Ranking de prioridades" : selected.name}</h2>
              </div>
              <button type="button" className="panel-collapse-button" onClick={() => setRightCollapsed(true)} title="Fechar painel" aria-label="Fechar painel"><ChevronsRight size={17} /></button>
            </div>
            <div className="context-panel-tabs" role="tablist" aria-label="Visualização do painel lateral">
              <button type="button" id="priority-ranking-tab" role="tab" aria-selected={rightPanelView === "ranking"} aria-controls="priority-ranking-panel" onClick={() => setRightPanelView("ranking")}><ListOrdered size={14} /> Ranking</button>
              <button type="button" id="neighborhood-details-tab" role="tab" aria-selected={rightPanelView === "details"} aria-controls="neighborhood-details-panel" onClick={() => setRightPanelView("details")}><FileText size={14} /> Ficha do bairro</button>
            </div>
            {rightPanelView === "ranking" ? (
              <PriorityRanking ranking={priorityRanking} selectedCode={selected.code} tideHeightMeters={tideSnapshot?.heightMeters ?? null} tideTrend={tideTrendLabel(tideSnapshot?.trend)} onSelect={selectNeighborhood} />
            ) : (
            <div className="context-detail-scroll" id="neighborhood-details-panel" role="tabpanel" aria-labelledby="neighborhood-details-tab">
              <section className="context-metric-card">
                <header><Droplets size={18} /><div><span>Índice de saneamento básico</span><strong>{formatNumber(selected.sanitation.index)}%</strong></div><b className="scope-badge">Bairro</b></header>
                <p>Índice Tyde: média simples das três coberturas domiciliares publicadas pelo IBGE.</p>
                <div className="metric-bars">
                  <div><span>Rede geral de água</span><b>{formatNumber(selected.sanitation.waterCoveragePercent)}%</b><i><em style={{ width: `${selected.sanitation.waterCoveragePercent}%` }} /></i></div>
                  <div><span>Esgotamento adequado</span><b>{formatNumber(selected.sanitation.sewerCoveragePercent)}%</b><i><em style={{ width: `${selected.sanitation.sewerCoveragePercent}%` }} /></i></div>
                  <div><span>Coleta de lixo</span><b>{formatNumber(selected.sanitation.wasteCollectionPercent)}%</b><i><em style={{ width: `${selected.sanitation.wasteCollectionPercent}%` }} /></i></div>
                </div>
                <small>Referência: Censo 2022 · {formatInteger(selected.sanitation.households)} domicílios na base.</small>
              </section>

              <section className="context-metric-card">
                <header><CloudRain size={18} /><div><span>Índice pluviométrico</span><strong>{formatNumber(selected.rainfall.rainfall24hMm)} mm / 24 h</strong></div><b className="scope-badge">Interpolado</b></header>
                <p>{selected.rainfall.method}. Estação mais próxima: {selected.rainfall.nearestStation}, a {formatNumber(selected.rainfall.nearestDistanceKm, 2)} km.</p>
                <small>Leituras APAC/CEMADEN usadas: {formatDateTime(selected.rainfall.oldestObservedAt)} a {formatDateTime(selected.rainfall.observedAt)} · {selected.rainfall.stationsUsed.length} estações.</small>
              </section>

              <section className="context-metric-card">
                <header><Waves size={18} /><div><span>Altura da maré</span><strong>{tideSnapshot ? `${formatNumber(tideSnapshot.heightMeters, 2)} m` : "Indisponível"}</strong></div><b className="scope-badge">Porto</b></header>
                {tideSnapshot ? <>
                  <p>Estimativa para {formatDateTime(tideSnapshot.evaluatedAt)}: {tideTrendLabel(tideSnapshot.trend)}. Próximo extremo previsto: {formatNumber(tideSnapshot.nextEvent.heightMeters, 2)} m às {formatDateTime(tideSnapshot.nextEvent.time)}.</p>
                  <small>Referência municipal: Porto do Recife, datum da Carta Náutica 902. A maré não é artificialmente diferenciada por bairro.</small>
                </> : <p>A atualização está fora do ano coberto pela tábua oficial carregada.</p>}
              </section>

              <section className="context-metric-card">
                <header><History size={18} /><div><span>Histórico epidemiológico</span><strong>{formatInteger(selected.epidemiology.totalRecords)} registros</strong></div><b className="scope-badge">Bairro</b></header>
                <div className="epidemiology-breakdown">
                  <span><b>{formatInteger(selected.epidemiology.totals.dengue)}</b>Dengue</span>
                  <span><b>{formatInteger(selected.epidemiology.totals.chikungunya)}</b>Chikungunya</span>
                  <span><b>{formatInteger(selected.epidemiology.totals.zika)}</b>Zika</span>
                </div>
                <p>Média anual descritiva: {formatNumber(selected.epidemiology.annualAverageRecordsPer100k)} registros por 100 mil habitantes em {period}.</p>
                {selected.epidemiology.dataGaps.length > 0 && <div className="data-gap"><Info size={14} /><span>Zika 2021 não foi computada: o recurso publicado contém código de outro agravo.</span></div>}
                <small>{selected.epidemiology.note}</small>
              </section>

              <section className="source-list" aria-label="Fontes dos indicadores">
                <h3>Fontes e rastreabilidade</h3>
                <a href={contextData.metadata.sources.sanitation.url} target="_blank" rel="noreferrer">IBGE · saneamento por bairro <ExternalLink size={13} /></a>
                <a href={contextData.metadata.sources.rainfall.url} target="_blank" rel="noreferrer">APAC · chuva acumulada 24 h <ExternalLink size={13} /></a>
                <a href={tideData.metadata.sourceUrl} target="_blank" rel="noreferrer">CHM · tábua de maré {tideData.metadata.year} <ExternalLink size={13} /></a>
                <a href={contextData.metadata.sources.epidemiology.url} target="_blank" rel="noreferrer">Dados Recife · histórico epidemiológico <ExternalLink size={13} /></a>
                <small>Base territorial atualizada em {formatDateTime(contextData.metadata.generatedAt)} · metodologia {contextData.metadata.methodologyVersion}.</small>
              </section>
            </div>
            )}
          </>}
        </aside>
      </div>
    </main>
  );
}
