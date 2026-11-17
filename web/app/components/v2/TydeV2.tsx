"use client";

import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Braces,
  CalendarRange,
  ClipboardList,
  CloudRain,
  Database,
  Droplets,
  Download,
  ExternalLink,
  FileClock,
  History,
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
  Target,
  Waves,
  X,
} from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import InteractiveMap, { type NeighborhoodCollection } from "../InteractiveMap";
import { aggregateCivilDefenseCsv, CIVIL_DEFENSE_CATEGORIES } from "../../../lib/civil-defense-occurrences.js";
import CivilDefenseSnapshotManifest from "../../civil-defense-snapshots.json";
import { DistrictInvestigation, countForCategory, type InvestigationNeighborhood, type OccurrenceEvidence } from "./DistrictInvestigation";
import type { MonitorEvent } from "./LiveMonitor";
import { NeighborhoodCommand, type NeighborhoodCommandItem } from "./NeighborhoodCommand";
import type { TideSourceDetails } from "./TidePanel";
import { tideAt, type NeighborhoodContextDataset, type TideEvent, type TideSnapshot } from "../../../lib/neighborhood-context";
import type { PriorityRankingEntry } from "../../../lib/priority-ranking.js";
import { HelpButton } from "./HelpButton";
import { PriorityDrawer } from "./PriorityDrawer";
import { DashboardTutorial } from "./DashboardTutorial";
import { createQaProbe } from "../../../lib/analytics/qa-probe";
import { CATEGORY_IDS } from "../../../lib/analytics/contract";

const CommunicationPanel = lazy(() => import("./CommunicationPanel").then((module) => ({ default: module.CommunicationPanel })));
const LiveMonitor = lazy(() => import("./LiveMonitor").then((module) => ({ default: module.LiveMonitor })));
const TidePanel = lazy(() => import("./TidePanel").then((module) => ({ default: module.TidePanel })));
const ProgressPanel = lazy(() => import("./ProgressPanel").then((module) => ({ default: module.ProgressPanel })));
const GoalsPanel = lazy(() => import("./GoalsPanel").then((module) => ({ default: module.GoalsPanel })));
const TerritorialActionsPanel = lazy(() => import("./TerritorialActionsPanel").then((module) => ({ default: module.TerritorialActionsPanel })));

const occurrenceSnapshots = CivilDefenseSnapshotManifest.snapshots as Record<number, OccurrenceEvidence>;
const occurrenceYears = Object.keys(occurrenceSnapshots).map(Number).sort((left, right) => right - left);
const latestOccurrenceYear = occurrenceYears[0] ?? new Date().getUTCFullYear();

export type TydeV2Theme = "light" | "dark";
export type TydeV2Indicator = "priority" | "sanitation" | "rainfall" | "epidemiology" | "tide";
type TerritoryView = "district" | "neighborhood";

type SourceRefreshResult = {
  id: string;
  available: boolean;
  status: number | null;
  state: "recent" | "reachable" | "stale" | "unavailable";
  observedAt?: string;
};

export type TydeV2Props = {
  contextData: NeighborhoodContextDataset;
  geography: NeighborhoodCollection;
  priorityRanking: PriorityRankingEntry[];
  districtContextData: NeighborhoodContextDataset;
  districtGeography: NeighborhoodCollection;
  districtPriorityRanking: PriorityRankingEntry[];
  tideSnapshot: TideSnapshot | null;
  tideEvents: TideEvent[];
  tideSource: TideSourceDetails;
  onRefreshData: () => Promise<boolean>;
  initialSelectedCode?: string;
  initialTheme?: TydeV2Theme;
};

const INDICATORS: Array<{ id: TydeV2Indicator; label: string; railLabel: string; icon: typeof Activity; description: string; help: string }> = [
  { id: "priority", label: "Prioridade de atenção", railLabel: "Prioridade", icon: ShieldCheck, description: "Síntese relativa para ordenar a atenção", help: "Compare os territórios pelo Índice Tyde, que reúne saneamento, chuva e histórico epidemiológico. A ordem orienta a atenção relativa e não representa um alerta oficial." },
  { id: "sanitation", label: "Cobertura de saneamento", railLabel: "Saneamento", icon: Droplets, description: "Água, esgoto e coleta domiciliar", help: "Consulte a cobertura de água, esgoto e coleta domiciliar a partir do Censo 2022. Use a camada para comparar a infraestrutura dos territórios." },
  { id: "rainfall", label: "Chuva acumulada em 24 h", railLabel: "Chuva", icon: CloudRain, description: "Chuva estimada a partir das estações", help: "Veja a chuva acumulada em 24 horas, estimada a partir das estações. Confira a data da leitura em Fontes: o último valor disponível pode estar desatualizado." },
  { id: "epidemiology", label: "Histórico epidemiológico", railLabel: "Histórico", icon: History, description: "Registros agregados de 2021 a 2025", help: "Compare registros históricos de dengue, chikungunya e zika entre 2021 e 2025. As contagens são agregadas por território e não indicam risco epidemiológico atual." },
  { id: "tide", label: "Tábua de maré", railLabel: "Maré", icon: Waves, description: "Referência municipal do Porto do Recife", help: "Consulte a altura estimada, a tendência e os horários de preamar e baixa-mar. A referência do Porto do Recife é a mesma para toda a cidade. Abra a tábua completa pelo cartão de maré." },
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

function countBucket(count: number): "zero" | "1_99" | "100_999" | "1000_plus" {
  return count <= 0 ? "zero" : count < 100 ? "1_99" : count < 1000 ? "100_999" : "1000_plus";
}

function sourceStateLabel(check: SourceRefreshResult | undefined, checking = false) {
  if (!check) return checking ? "Verificando…" : "Não verificada";
  if (check.state === "unavailable") return "Sem resposta";
  if (check.state === "stale") return check.observedAt ? `Último registro: ${formatDate(check.observedAt)}` : "Dados antigos";
  if (check.state === "recent") return check.id === "rainfall" ? "Leituras recentes" : `Leitura recente${check.observedAt ? ` · ${formatDate(check.observedAt)}` : ""}`;
  if (check.id === "tide") return "PDF acessível";
  if (check.id === "cemaden") return "Site acessível";
  if (check.id === "epidemiology") return "Catálogo acessível";
  return "Arquivo acessível";
}

function isStale(value: string, now: number) {
  const age = now - Date.parse(value);
  return !Number.isFinite(age) || age > 2 * 60 * 60_000;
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

export function TydeV2({
  contextData,
  geography,
  priorityRanking,
  districtContextData,
  districtGeography,
  districtPriorityRanking,
  tideSnapshot,
  tideEvents,
  tideSource,
  onRefreshData,
  initialSelectedCode,
  initialTheme = "light",
}: TydeV2Props) {
  const [qa] = useState(createQaProbe);
  const [territoryView, setTerritoryView] = useState<TerritoryView>("district");
  const activeContext = territoryView === "district" ? districtContextData : contextData;
  const activeGeography = territoryView === "district" ? districtGeography : geography;
  const activeRanking = territoryView === "district" ? districtPriorityRanking : priorityRanking;
  const territoryPlural = territoryView === "district" ? "distritos sanitários" : "bairros";
  const territorySingular = territoryView === "district" ? "distrito sanitário" : "bairro";
  const sortedTerritories = useMemo(
    () => [...activeContext.neighborhoods].sort((left, right) => left.name.localeCompare(right.name, "pt-BR")),
    [activeContext.neighborhoods],
  );
  const byCode = useMemo(() => new Map(activeContext.neighborhoods.map((item) => [item.code, item])), [activeContext.neighborhoods]);
  const rpaByCode = useMemo(() => new Map(activeGeography.features.map((item) => [item.properties.code, item.properties.rpa])), [activeGeography.features]);
  const defaultCode = districtPriorityRanking[0]?.code ?? districtContextData.neighborhoods[0]?.code ?? "";
  const [selectedCode, setSelectedCode] = useState(defaultCode);
  const [selectedCodes, setSelectedCodes] = useState({ district: defaultCode, neighborhood: initialSelectedCode ?? priorityRanking[0]?.code ?? "" });
  const [mapSelectedCode, setMapSelectedCode] = useState<string | null>(null);
  const [theme, setTheme] = useState<TydeV2Theme>(initialTheme);
  const [indicator, setIndicator] = useState<TydeV2Indicator>("priority");
  const [query, setQuery] = useState("");
  const [queueOpen, setQueueOpen] = useState(true);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const queueTriggerRef = useRef<HTMLButtonElement>(null);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [communicationOpen, setCommunicationOpen] = useState(false);
  const [monitorOpen, setMonitorOpen] = useState(false);
  const [tideOpen, setTideOpen] = useState(false);
  const [progressOpen, setProgressOpen] = useState(false);
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [investigationOpen, setInvestigationOpen] = useState(false);
  const [actionPanelOpen, setActionPanelOpen] = useState(false);
  const [actionNeighborhoodCode, setActionNeighborhoodCode] = useState<string | null>(null);
  const [investigationYear, setInvestigationYear] = useState(latestOccurrenceYear);
  const [investigationCategory, setInvestigationCategory] = useState("all");
  const [investigationEvidenceByYear, setInvestigationEvidenceByYear] = useState<Record<number, OccurrenceEvidence>>(occurrenceSnapshots);
  const investigationEvidence = investigationEvidenceByYear[investigationYear] ?? null;
  const [investigationRefresh, setInvestigationRefresh] = useState(0);
  const [inspectedNeighborhoodCode, setInspectedNeighborhoodCode] = useState<string | null>(null);
  const importedYears = useRef(new Set<number>());
  const [storedCycles, setStoredCycles] = useState(1);
  const [currentTide, setCurrentTide] = useState(tideSnapshot);
  const [refreshStatus, setRefreshStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [sourceChecks, setSourceChecks] = useState<SourceRefreshResult[]>([]);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const [monitorEvents, setMonitorEvents] = useState<MonitorEvent[]>(() => [
    ...priorityRanking.slice(0, 6).map((item) => ({
      id: `snapshot-${item.code}`,
      time: contextData.metadata.generatedAt,
      region: item.name,
      message: `Status atualizado em: ${item.name}. Prioridade #${item.position}, índice ${item.priorityScore}/100.`,
    })),
  ]);

  useEffect(() => qa.start(), [qa]);
  useEffect(() => {
    qa.setOverlays([
      ...(queueOpen ? ["priority_queue" as const] : []),
      ...(sourcesOpen ? ["sources_panel" as const] : []),
      ...(investigationOpen ? ["district_investigation" as const] : []),
      ...(actionPanelOpen ? ["territorial_actions" as const] : []),
      ...(goalsOpen ? ["territorial_goals" as const] : []),
      ...(progressOpen ? ["territorial_progression" as const] : []),
      ...(monitorOpen ? ["territorial_monitor" as const] : []),
      ...(communicationOpen ? ["operational_communication" as const] : []),
      ...(tideOpen ? ["tide_panel" as const] : []),
      ...(tutorialOpen ? ["tutorial" as const] : []),
    ]);
  }, [qa, queueOpen, sourcesOpen, investigationOpen, actionPanelOpen, goalsOpen, progressOpen, monitorOpen, communicationOpen, tideOpen, tutorialOpen]);

  useEffect(() => {
    const initialUpdate = window.setTimeout(() => setNow(Date.now()), 0);
    const interval = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => {
      window.clearTimeout(initialUpdate);
      window.clearInterval(interval);
    };
  }, []);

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

  useEffect(() => {
    const storageKey = "tyde-v2-data-archive";
    const archiveCycle = window.setTimeout(() => {
      try {
        const archive = JSON.parse(window.localStorage.getItem(storageKey) ?? "[]") as Array<{ generatedAt: string }>;
        if (!archive.some((item) => item.generatedAt === contextData.metadata.generatedAt)) {
          archive.unshift({
            generatedAt: contextData.metadata.generatedAt,
            methodologyVersion: contextData.metadata.methodologyVersion,
            neighborhoods: contextData.neighborhoods.map((item) => ({
              code: item.code,
              sanitationIndex: item.sanitation.index,
              rainfall24hMm: item.rainfall.rainfall24hMm,
              epidemiologyRecords: item.epidemiology.totalRecords,
              population2022: item.population2022,
            })),
          } as { generatedAt: string });
        }
        const retained = archive.slice(0, 24);
        window.localStorage.setItem(storageKey, JSON.stringify(retained));
        setStoredCycles(retained.length);
      } catch {
        setStoredCycles(1);
      }
    }, 0);
    return () => window.clearTimeout(archiveCycle);
  }, [contextData]);

  useEffect(() => {
    let active = true;
    for (const year of occurrenceYears) {
      if (investigationRefresh === 0) {
        try {
          const saved = window.localStorage.getItem(`tyde-civil-defense-${year}`);
          const imported = saved ? JSON.parse(saved) as OccurrenceEvidence : null;
          if (imported?.year === year && Array.isArray(imported.records) && imported.source?.name?.startsWith("CSV importado")) {
            importedYears.current.add(year);
            window.setTimeout(() => {
              if (active && importedYears.current.has(year)) setInvestigationEvidenceByYear((current) => ({ ...current, [year]: imported }));
            }, 0);
          }
        } catch { /* A cópia oficial agregada já está disponível. */ }
      }
      void (async () => {
        try {
          const response = await fetch(`/api/public/occurrences?year=${year}`);
          if (!response.ok) return;
          const payload = await response.json() as OccurrenceEvidence;
          if (!active || importedYears.current.has(year) || payload.year !== year || !Array.isArray(payload.records)) return;
          setInvestigationEvidenceByYear((current) => ({ ...current, [year]: payload }));
        } catch { /* A cópia oficial agregada continua disponível sem conexão. */ }
      })();
    }
    return () => { active = false; };
  }, [investigationRefresh]);

  const priorityByCode = useMemo(() => new Map(activeRanking.map((item) => [item.code, item])), [activeRanking]);

  const selected = byCode.get(selectedCode) ?? sortedTerritories[0];
  const selectedPriority = selected ? priorityByCode.get(selected.code) : undefined;
  const rainfallStale = selected && now !== null ? isStale(selected.rainfall.oldestObservedAt, now) : true;
  const indicatorMeta = INDICATORS.find((item) => item.id === indicator) ?? INDICATORS[0];
  const indicatorDescription = indicatorMeta.description;
  const indicatorLabel = indicatorMeta.label;
  const topCount = activeRanking.filter((item) => item.level === "top20").length;
  const attentionCount = activeRanking.filter((item) => item.level === "next30").length;
  const indicatorLegend = indicator === "priority"
    ? [`Acompanhamento · ${topCount + attentionCount + 1}º–${activeRanking.length}º`, `Atenção · ${topCount + 1}º–${topCount + attentionCount}º`, `Prioritária · 1º–${topCount}º`]
    : INDICATOR_LEGENDS[indicator];
  const filteredRanking = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("pt-BR");
    return normalized
      ? activeRanking.filter((item) => item.name.toLocaleLowerCase("pt-BR").includes(normalized))
      : activeRanking;
  }, [activeRanking, query]);
  const territoryCommands = useMemo<NeighborhoodCommandItem[]>(() => sortedTerritories.map((item) => {
    const priority = priorityByCode.get(item.code);
    return {
      code: item.code,
      name: item.name,
      rpa: rpaByCode.get(item.code),
      priorityPosition: priority?.position,
      priorityScore: priority?.priorityScore,
    };
  }), [priorityByCode, rpaByCode, sortedTerritories]);

  function switchTerritoryView(view: TerritoryView, code?: string) {
    if (view === territoryView) return;
    qa.emit({ event_name: "territory_level_changed", feature_id: "territory_scope", from_level: territoryView, to_level: view });
    setInvestigationOpen(false);
    setActionPanelOpen(false);
    setInspectedNeighborhoodCode(null);
    setTerritoryView(view);
    setSelectedCode(code ?? selectedCodes[view]);
    if (code) setSelectedCodes((current) => ({ ...current, [view]: code }));
    setMapSelectedCode(code ?? null);
    setQuery("");
  }

  function selectNeighborhood(code: string, origin: "busca" | "mapa" | "ranking" = "mapa") {
    const next = byCode.get(code);
    if (!next) return;
    setMapSelectedCode(code);
    if (code === selectedCode) return;
    setActionPanelOpen(false);
    const priority = priorityByCode.get(code);
    qa.emit({ event_name: "territory_selected", feature_id: "territory_selection", origin: origin === "busca" ? "search" : origin === "mapa" ? "map" : "ranking",
      territory_level: territoryView, rank_bucket: priority?.level === "top20" ? "top_20" : priority?.level === "next30" ? "middle" : "bottom" });
    setSelectedCode(code);
    setSelectedCodes((current) => ({ ...current, [territoryView]: code }));
    if (territoryView === "district") setInspectedNeighborhoodCode(null);
    setMonitorEvents((current) => [{
      id: `territory-${Date.now()}`,
      time: new Date().toISOString(),
      region: next.name,
      message: `Status atualizado em: ${next.name}. Seleção pela ${origin}; prioridade #${priority?.position ?? "—"}, índice ${priority?.priorityScore ?? "—"}/100.`,
    }, ...current].slice(0, 40));
  }

  function clearMapSelection() {
    if (investigationOpen) {
      setInspectedNeighborhoodCode(null);
      return;
    }
    setMapSelectedCode(null);
    const firstPriorityCode = activeRanking[0]?.code;
    if (firstPriorityCode) {
      setSelectedCode(firstPriorityCode);
      setSelectedCodes((current) => ({ ...current, [territoryView]: firstPriorityCode }));
    }
  }

  function openInvestigation() {
    setActionPanelOpen(false);
    setInvestigationOpen(true);
    setInspectedNeighborhoodCode(null);
    setQueueOpen(false);
    setCommunicationOpen(false);
    setMonitorOpen(false);
    setTideOpen(false);
    setProgressOpen(false);
    setGoalsOpen(false);
  }

  function openActionPanel(neighborhoodCode: string | null = null) {
    setActionNeighborhoodCode(neighborhoodCode);
    setActionPanelOpen(true);
    setInvestigationOpen(false);
    setQueueOpen(false);
    setSourcesOpen(false);
    setCommunicationOpen(false);
    setMonitorOpen(false);
    setTideOpen(false);
    setProgressOpen(false);
    setGoalsOpen(false);
  }

  function openTutorial() {
    setSourcesOpen(false);
    setInvestigationOpen(false);
    setActionPanelOpen(false);
    setCommunicationOpen(false);
    setMonitorOpen(false);
    setTideOpen(false);
    setProgressOpen(false);
    setGoalsOpen(false);
    setTutorialOpen(true);
  }

  function changeIndicator(next: TydeV2Indicator) {
    if (next === indicator) return;
    qa.emit({ event_name: "indicator_changed", feature_id: "indicator_comparison", indicator_id: next, previous_indicator_id: indicator });
    setIndicator(next);
  }

  function changeInvestigationCategory(next: string) {
    if (next === investigationCategory) return;
    const categoryId = next === "all" ? CATEGORY_IDS[0] : CATEGORY_IDS[CIVIL_DEFENSE_CATEGORIES.indexOf(next) + 1];
    if (categoryId) qa.emit({ event_name: "investigation_category_changed", feature_id: "district_investigation", category_id: categoryId });
    setInvestigationCategory(next);
  }

  function selectInvestigationNeighborhood(code: string) {
    if (code === inspectedNeighborhoodCode) return;
    qa.emit({ event_name: "territory_selected", feature_id: "territory_selection", origin: "investigation", territory_level: "neighborhood" });
    setInspectedNeighborhoodCode(code);
  }

  async function importOccurrenceCsv(file: File) {
    const action_id = qa.actionId();
    qa.emit({ event_name: "action_started", action_id, feature_id: "district_investigation", action_type: "csv_import", result_scope: "browser_local" });
    try {
    const year = investigationYear;
    if (file.size > 30_000_000) throw new Error("O CSV deve ter até 30 MB.");
    const buffer = await file.arrayBuffer();
    let csv: string;
    try { csv = new TextDecoder("utf-8", { fatal: true }).decode(buffer); }
    catch { csv = new TextDecoder("windows-1252").decode(buffer); }
    const neighborhoods = geography.features.map((feature) => ({ code: feature.properties.code, name: feature.properties.name }));
    const aggregate = aggregateCivilDefenseCsv(csv, year, neighborhoods);
    if (!aggregate.matchedRecords) throw new Error("Nenhum bairro do Recife foi reconhecido neste CSV.");
    const imported: OccurrenceEvidence = {
      ...aggregate,
      source: {
        name: `CSV importado neste navegador · ${file.name}`,
        url: "https://dados.recife.pe.gov.br/dataset/registro-de-atendimentos-da-defesa-civil",
        importedAt: new Date().toISOString(),
        granularity: "Bairro informado no CSV; sem coordenadas publicadas",
      },
    };
    window.localStorage.setItem(`tyde-civil-defense-${year}`, JSON.stringify(imported));
    importedYears.current.add(year);
    setInvestigationEvidenceByYear((current) => ({ ...current, [year]: imported }));
    qa.emit({ event_name: "csv_import_result", action_id, feature_id: "district_investigation", outcome: "success",
      row_count_bucket: countBucket(aggregate.matchedRecords + aggregate.unmatchedRecords),
      matched_records_bucket: countBucket(aggregate.matchedRecords), result_scope: "browser_local" });
    } catch (cause) {
      qa.emit({ event_name: "csv_import_result", action_id, feature_id: "district_investigation", outcome: "invalid",
        row_count_bucket: "zero", matched_records_bucket: "zero", result_scope: "browser_local" });
      throw cause;
    }
  }

  const selectedDistrict = territoryView === "district" ? districtGeography.features.find((feature) => feature.properties.code === selected?.code) : null;
  const actionDistricts = useMemo(() => districtGeography.features.map((feature) => ({ code: feature.properties.code, name: feature.properties.name, neighborhoodCodes: feature.properties.neighborhoodCodes ?? [] })), [districtGeography.features]);
  const actionNeighborhoods = useMemo(() => contextData.neighborhoods.map((item) => ({ code: item.code, name: item.name })), [contextData.neighborhoods]);
  const actionScopeDistrictCode = territoryView === "district" ? mapSelectedCode ?? (actionNeighborhoodCode ? selectedDistrict?.properties.code ?? null : null) : null;
  const districtNeighborhoodCodes = selectedDistrict?.properties.neighborhoodCodes ?? [];
  const districtNeighborhoodSet = useMemo(() => new Set(selectedDistrict?.properties.neighborhoodCodes ?? []), [selectedDistrict]);
  const investigationNeighborhoods = useMemo<InvestigationNeighborhood[]>(() => contextData.neighborhoods
    .filter((item) => districtNeighborhoodSet.has(item.code))
    .map((item) => {
      const priority = priorityRanking.find((entry) => entry.code === item.code);
      return {
        code: item.code,
        name: item.name,
        population2022: item.population2022,
        sanitationIndex: item.sanitation.index,
        rainfall24hMm: item.rainfall.rainfall24hMm,
        priorityPosition: priority?.position ?? 95,
        priorityScore: priority?.priorityScore ?? 0,
      };
    }), [contextData.neighborhoods, districtNeighborhoodSet, priorityRanking]);
  const occurrenceCounts = useMemo(() => new Map(investigationEvidence?.year === investigationYear
    ? investigationEvidence.records.map((record) => [record.code, countForCategory(record, investigationCategory)] as const)
    : []), [investigationEvidence, investigationYear, investigationCategory]);
  const maximumOccurrenceCount = Math.max(0, ...investigationNeighborhoods.map((item) => occurrenceCounts.get(item.code) ?? 0));

  const mapCollection = useMemo(() => ({
    ...activeGeography,
    features: activeGeography.features.map((feature) => {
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
  }) as NeighborhoodCollection, [activeGeography, byCode, priorityByCode, tideSnapshot?.heightMeters]);

  const investigationMapCollection = useMemo(() => ({
    ...geography,
    features: geography.features.filter((feature) => districtNeighborhoodSet.has(feature.properties.code)).map((feature) => {
      const context = contextData.neighborhoods.find((item) => item.code === feature.properties.code);
      const count = occurrenceCounts.get(feature.properties.code) ?? 0;
      return {
        ...feature,
        properties: {
          ...feature.properties,
          sanitationIndex: context?.sanitation.index ?? 0,
          rainfall24hMm: context?.rainfall.rainfall24hMm ?? 0,
          tideHeightMeters: tideSnapshot?.heightMeters ?? 0,
          epidemiologyRecords: context?.epidemiology.totalRecords ?? 0,
          epidemiologyPeriod: context ? `${context.epidemiology.period.startYear}–${context.epidemiology.period.endYear}` : "",
          coverageBand: context ? context.sanitation.index >= 90 ? "high" : context.sanitation.index >= 75 ? "intermediate" : "low" : "low",
          occurrenceCount: investigationEvidence?.year === investigationYear ? count : undefined,
          occurrenceBand: investigationEvidence?.year !== investigationYear ? "unknown" : count === 0 ? "none" : count === maximumOccurrenceCount ? "critical" : "watch",
        },
      };
    }),
  }) as NeighborhoodCollection, [geography, districtNeighborhoodSet, contextData.neighborhoods, occurrenceCounts, investigationEvidence?.year, investigationYear, maximumOccurrenceCount, tideSnapshot?.heightMeters]);

  if (!selected) return null;

  const firstDistrictNeighborhood = priorityRanking.find((item) => districtNeighborhoodSet.has(item.code))?.code;

  const activeSources = [
    { id: "sanitation", label: "Saneamento", meta: `${territoryView === "district" ? "Bairros → distrito" : "Bairro"} · IBGE população ${contextData.metadata.sources.population.fileDate} / saneamento ${contextData.metadata.sources.sanitation.fileDate} · em cache`, url: contextData.metadata.sources.sanitation.url },
    { id: "rainfall", label: "Chuva", meta: `${territoryView === "district" ? "Estações → bairros → distrito" : "Estações → bairro"} · snapshot`, url: contextData.metadata.sources.rainfall.url },
    { id: "epidemiology", label: "Epidemiologia", meta: `${territoryView === "district" ? "Bairros → distrito" : "Bairro"} · ${selected.epidemiology.period.startYear}–${selected.epidemiology.period.endYear} · histórico`, url: contextData.metadata.sources.epidemiology.url },
    { id: "tide", label: "Maré", meta: `${tideSource.station} · previsão anual`, url: tideSource.url },
  ];
  const plannedSources = [
    { id: "river-level", label: "APAC · nível dos rios", meta: "Condição hidrológica · integração mapeada", url: "https://geoportal.apac.pe.gov.br/server/rest/services/SIRH/mon_nivel_rios_pe/MapServer" },
    { id: "cemaden", label: "CEMADEN · estações", meta: "Chuva e hidrologia · integração mapeada", url: "https://mapainterativo.cemaden.gov.br/" },
    { id: "civil-defense", label: "Defesa Civil do Recife", meta: "Solicitações · conferir data do último registro", url: "https://dados.recife.pe.gov.br/api/3/action/package_show?id=demandas-dos-cidadaos-e-servicos-dados-vivos-recife" },
  ];

  async function refreshSources(sourceIds?: string[], manual = true) {
    if (refreshStatus === "loading") return;
    const action_id = manual ? qa.actionId() : undefined;
    if (manual) qa.emit({ event_name: "action_started", action_id, feature_id: "data_sources", action_type: "source_refresh", result_scope: "api_remote" });
    setRefreshStatus("loading");
    try {
      const sourceRequest = fetch("/api/sources/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceIds }),
      });
      const rainRequest = !sourceIds || sourceIds.includes("rainfall") ? onRefreshData() : Promise.resolve(true);
      const [response, rainUpdated] = await Promise.all([sourceRequest, rainRequest]);
      if (!response.ok) throw new Error("source refresh failed");
      const payload = await response.json() as { checkedAt: string; sources: SourceRefreshResult[] };
      setSourceChecks((current) => {
        const merged = new Map(current.map((source) => [source.id, source]));
        payload.sources.forEach((source) => merged.set(source.id, source));
        return [...merged.values()];
      });
      setLastCheckedAt(payload.checkedAt);
      if (!rainUpdated) throw new Error("APAC rainfall refresh failed");
      setRefreshStatus("success");
      if (manual) qa.emit({ event_name: "source_refresh_result", action_id, trigger: "manual", outcome: "success", freshness_bucket: "unknown" });
      window.setTimeout(() => setRefreshStatus("idle"), 5_000);
    } catch {
      setRefreshStatus("error");
      if (manual) qa.emit({ event_name: "source_refresh_result", action_id, trigger: "manual", outcome: "failure", freshness_bucket: "unknown" });
      window.setTimeout(() => setRefreshStatus("idle"), 5_000);
    }
  }

  function openSources() {
    setActionPanelOpen(false);
    setSourcesOpen(true);
    void refreshSources(undefined, false);
  }

  function sourceAvailability(id: string) {
    return sourceChecks.find((source) => source.id === id);
  }

  const sourcesPending = refreshStatus === "loading" && sourceChecks.length === 0;

  const mapReadout = (
    <div className="v2-map-readout">
      {investigationOpen ? <>
        <span>Atendimentos históricos da Defesa Civil · {investigationYear}</span>
        <h2>{investigationCategory === "all" ? "Ocorrências por bairro" : investigationCategory}</h2>
        <div className="v2-map-legend" aria-label="Legenda de registros por bairro">
          <span><i className="neutral" />{investigationEvidence?.year === investigationYear ? "Sem registro" : "Sem dados"}</span>
          {investigationEvidence?.year === investigationYear ? <><span><i className="watch" />Outros registros</span><span><i className="critical" />Maior contagem</span></> : null}
        </div>
      </> : <>
        <span>{indicatorDescription}</span>
        <h2>{indicatorLabel}</h2>
        <div className="v2-map-legend" aria-label={`Legenda de ${indicatorLabel}`}>
          <span><i className="stable" />{indicatorLegend[0]}</span>
          <span><i className="watch" />{indicatorLegend[1]}</span>
          <span><i className="critical" />{indicatorLegend[2]}</span>
        </div>
        {indicator === "priority" ? <p className="v2-priority-legend-note">Cor pela posição na fila. O índice Tyde é a pontuação de 0 a 100.</p> : null}
        {indicator === "tide" ? <button type="button" className="v2-open-tide" onClick={() => { setActionPanelOpen(false); setTideOpen(true); setQueueOpen(false); setCommunicationOpen(false); setMonitorOpen(false); setProgressOpen(false); setGoalsOpen(false); }}><Waves size={13} /> Abrir tábua completa</button> : null}
      </>}
    </div>
  );

  return (
    <main className={`tyde-v2 ${theme === "dark" ? "is-dark" : "is-light"}`} data-testid="tyde-v2" data-theme={theme}>
      <header className="v2-commandbar">
        <div className="v2-brand" aria-label="Tyde, inteligência territorial">
          <span className="v2-brand-image" aria-hidden="true" />
          <span>Operação Recife</span>
        </div>
        <div className="v2-city-title">
          <span>Recife · {activeContext.neighborhoods.length} {territoryPlural} mapeados</span>
          <h1>Decisão territorial</h1>
        </div>
        <NeighborhoodCommand key={territoryView} items={territoryCommands} selectedCode={selected.code} scope={territoryView} onSelect={(code) => selectNeighborhood(code, "busca")} />
        <div className="v2-command-actions">
          <button type="button" className="v2-tutorial-trigger" onClick={openTutorial} aria-label="Abrir tutorial" data-testid="v2-tutorial-trigger"><BookOpen size={18} /><span>Tutorial</span></button>
          <button type="button" className="v2-square-button" onClick={() => refreshSources()} disabled={refreshStatus === "loading"} aria-label="Atualizar chuva e testar fontes" title="Atualizar chuva e testar fontes" data-testid="v2-refresh-sources"><RefreshCw size={18} className={refreshStatus === "loading" ? "is-spinning" : ""} /></button>
          <button type="button" className="v2-square-button" onClick={() => setTheme(theme === "light" ? "dark" : "light")} aria-label={`Ativar tema ${theme === "light" ? "escuro" : "claro"}`} title={`Tema ${theme === "light" ? "escuro" : "claro"}`} data-testid="v2-theme-toggle">{theme === "light" ? <Moon size={18} /> : <Sun size={18} />}</button>
        </div>
      </header>

      <div className="v2-situation-room">
        <nav className="v2-mode-rail" aria-label="Camadas do mapa e gestão territorial">
          <span className="v2-rail-caption">Camadas</span>
          <div className="v2-rail-layer-list">{INDICATORS.filter((item) => item.id !== "epidemiology").map((item) => {
            const Icon = item.icon;
            return <HelpButton helpTitle={item.label} explanation={item.help} key={item.id} type="button" className={indicator === item.id ? "active" : ""} data-indicator={item.id} onClick={() => changeIndicator(item.id)} aria-pressed={indicator === item.id} data-testid={`v2-indicator-${item.id}`}><Icon size={19} /><span>{item.railLabel}</span></HelpButton>;
          })}</div>
          <span className="v2-rail-section-label">Gestão</span>
          <div className="v2-rail-tool-list">
            <HelpButton helpTitle="Ações territoriais" explanation="Registre ações por distrito e bairro, com responsável, prazo e situação. Os registros ficam salvos neste navegador." type="button" className={actionPanelOpen ? "active" : ""} onClick={() => actionPanelOpen ? setActionPanelOpen(false) : openActionPanel()} aria-pressed={actionPanelOpen} data-testid="v2-actions-trigger"><ClipboardList size={18} /><span>Ações</span></HelpButton>
            <HelpButton helpTitle="Progressão territorial" explanation="Compare os ciclos de dados disponíveis para acompanhar a evolução dos indicadores do território selecionado." type="button" className={progressOpen ? "active" : ""} onClick={() => { setActionPanelOpen(false); setProgressOpen((current) => !current); setGoalsOpen(false); setMonitorOpen(false); setCommunicationOpen(false); setTideOpen(false); setQueueOpen(false); }} aria-pressed={progressOpen} data-testid="v2-progress-trigger"><CalendarRange size={18} /><span>Progressão</span></HelpButton>
            <HelpButton helpTitle="Metas territoriais" explanation="Defina metas para os indicadores do território selecionado e acompanhe seus objetivos neste navegador." type="button" className={goalsOpen ? "active" : ""} onClick={() => { setActionPanelOpen(false); setGoalsOpen((current) => !current); setProgressOpen(false); setMonitorOpen(false); setCommunicationOpen(false); setTideOpen(false); setQueueOpen(false); }} aria-pressed={goalsOpen} data-testid="v2-goals-trigger"><Target size={18} /><span>Metas</span></HelpButton>
            <HelpButton type="button" helpTitle="Histórico epidemiológico" explanation={INDICATORS.find((item) => item.id === "epidemiology")!.help} className={indicator === "epidemiology" ? "active" : ""} data-indicator="epidemiology" onClick={() => changeIndicator("epidemiology")} aria-pressed={indicator === "epidemiology"} data-testid="v2-indicator-epidemiology"><History size={19} /><span>Histórico</span></HelpButton>
            <HelpButton helpTitle="Monitor territorial" explanation="Consulte as atualizações de dados e as seleções recentes de territórios durante o uso do painel." type="button" className={`v2-rail-monitor ${monitorOpen ? "active" : ""}`} onClick={() => { setActionPanelOpen(false); setMonitorOpen((current) => !current); setProgressOpen(false); setGoalsOpen(false); setCommunicationOpen(false); setTideOpen(false); setQueueOpen(false); }} aria-pressed={monitorOpen}><SquareTerminal size={18} /><span>Monitor</span></HelpButton>
            <HelpButton helpTitle="Comunicação operacional" explanation="Organize locais de apoio e contatos das equipes para o acompanhamento territorial. As informações cadastradas ficam salvas neste navegador." type="button" className={`v2-rail-communication ${communicationOpen ? "active" : ""}`} onClick={() => { setActionPanelOpen(false); setCommunicationOpen((current) => !current); setProgressOpen(false); setGoalsOpen(false); setMonitorOpen(false); setTideOpen(false); setQueueOpen(false); }} aria-pressed={communicationOpen}><RadioTower size={18} /><span>Comunicação</span></HelpButton>
            <HelpButton helpTitle="Fontes e limitações" explanation="Confira a origem, a data de referência e as limitações dos indicadores. Teste as conexões e baixe a base territorial consolidada." type="button" className="v2-rail-source" onClick={() => { openSources(); setProgressOpen(false); setGoalsOpen(false); setCommunicationOpen(false); setMonitorOpen(false); setTideOpen(false); }} aria-label="Abrir conexões, fontes e limitações"><Database size={18} /><span>Fontes</span></HelpButton>
          </div>
        </nav>

        <section className="v2-decision-dock" aria-label={`Por que priorizar ${selected.name}`} aria-live="polite">
          <header className="v2-dashboard-heading"><div><span>Visão do território selecionado</span><h3>Painel de prioridades</h3></div><span className="v2-selected-badge"><MapPinned size={14} />{selected.name}</span>
            <div className="v2-priority-toolbar" aria-label="Controles de prioridade territorial">
              <div className="v2-territory-switch" role="group" aria-label="Unidade territorial da visualização">
                <button type="button" className={territoryView === "district" ? "active" : ""} onClick={() => switchTerritoryView("district")} aria-pressed={territoryView === "district"} data-testid="v2-view-district">Distritos</button>
                <button type="button" className={territoryView === "neighborhood" ? "active" : ""} onClick={() => switchTerritoryView("neighborhood")} aria-pressed={territoryView === "neighborhood"} data-testid="v2-view-neighborhood">Bairros</button>
              </div>
              <button ref={queueTriggerRef} type="button" className="v2-queue-trigger" aria-label="Alternar fila de prioridade" onClick={() => { setActionPanelOpen(false); setQueueOpen(!queueOpen); setCommunicationOpen(false); setMonitorOpen(false); setTideOpen(false); setProgressOpen(false); setGoalsOpen(false); }} aria-expanded={queueOpen} aria-controls="v2-priority-queue"><ListFilter size={17} /><span>Fila de prioridade</span><b>{activeRanking.length}</b></button>
            </div>
          </header>
          <div className="v2-dashboard-cards">
            <div className="v2-territory-identity">
              <span className={`v2-score ${priorityTone(selectedPriority)}`}>{selectedPriority?.priorityScore ?? "—"}</span>
              <div><small>Índice Tyde · {selectedPriority?.priorityScore ?? "—"}/100</small><h2>{selected.name}</h2><p>{priorityLabel(selectedPriority)} · #{selectedPriority?.position ?? "—"} de {activeRanking.length}{territoryView === "district" ? ` · ${districtNeighborhoodCodes.length} bairros` : ""}</p><div className="v2-district-action-slot">{firstDistrictNeighborhood ? <button type="button" className="v2-district-drilldown" aria-label={`Investigar ${selected.name} por bairro e atendimentos`} onClick={openInvestigation}>Investigar distrito <ArrowUpRight size={12} /></button> : null}</div></div>
            </div>
            <div className="v2-dock-metrics">
              <div className="v2-metric-item is-sanitation"><span className="v2-metric-icon"><Droplets size={19} /></span><span className="v2-metric-copy"><small>Saneamento</small><strong>{formatNumber(selected.sanitation.index, 1)}<em>%</em></strong></span></div>
              <div className="v2-metric-item is-rainfall"><span className="v2-metric-icon"><CloudRain size={19} /></span><span className="v2-metric-copy"><small>Chuva em 24 h</small><strong>{formatNumber(selected.rainfall.rainfall24hMm, 1)} <em>mm</em></strong></span></div>
              <div className="v2-metric-item is-epidemiology"><span className="v2-metric-icon"><History size={19} /></span><span className="v2-metric-copy"><small>Histórico epidemiológico</small><strong>{formatNumber(selected.epidemiology.totalRecords)}</strong></span></div>
              <button type="button" className="v2-metric-item v2-tide-shortcut" onClick={() => { setActionPanelOpen(false); setTideOpen(true); setQueueOpen(false); setCommunicationOpen(false); setMonitorOpen(false); setProgressOpen(false); setGoalsOpen(false); }} aria-label="Abrir tábua de maré"><span className="v2-metric-icon"><Waves size={19} /></span><span className="v2-metric-copy"><small>Maré de referência</small><strong>{currentTide ? `${formatNumber(currentTide.heightMeters, 2)} m` : "N/D"}</strong><em>{currentTide ? trendLabel(currentTide.trend) : "Ver tábua"}</em></span><ArrowUpRight size={13} /></button>
            </div>
          </div>
        </section>

        <section className={`v2-map-stage ${queueOpen ? "has-queue" : ""}`} aria-label="Mapa operacional do Recife">
          <InteractiveMap
            collection={investigationOpen ? investigationMapCollection : mapCollection}
            selectedCode={investigationOpen ? inspectedNeighborhoodCode : mapSelectedCode}
            theme={theme}
            onSelect={(code) => investigationOpen ? selectInvestigationNeighborhood(code) : selectNeighborhood(code, "mapa")}
            onClearSelection={clearMapSelection}
            mode={investigationOpen ? "occurrences" : indicator}
            focusFeature={investigationOpen ? selectedDistrict : null}
            tideBand={tideBandFor(currentTide)}
            tideHeightMeters={currentTide?.heightMeters}
            overlay={mapReadout}
            territoryPlural={investigationOpen ? "bairros do distrito" : territoryPlural}
          />

          <PriorityDrawer open={queueOpen} onClose={() => { setQueueOpen(false); queueTriggerRef.current?.focus(); }}>
            <label className="v2-queue-search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar no ranking" aria-label={`Buscar ${territorySingular} no ranking`} data-testid="v2-ranking-search" /></label>
            <div className="v2-queue-list" role="list">
              {filteredRanking.map((item) => <button type="button" key={item.code} className={item.code === selected.code ? "active" : ""} onClick={() => selectNeighborhood(item.code, "ranking")} aria-pressed={item.code === selected.code} data-testid={`v2-ranking-item-${item.code}`}><b>#{String(item.position).padStart(2, "0")}</b><span><strong>{item.name}</strong><small>Índice Tyde {item.priorityScore}/100</small></span><em>{item.priorityScore}</em></button>)}
              {!filteredRanking.length ? <p className="v2-empty">Nenhum {territorySingular} encontrado.</p> : null}
            </div>
            <p className="v2-queue-note"><AlertTriangle size={13} /> Triagem exploratória entre {territoryPlural}. Indicadores e pesos aguardam validação; não substitui risco nem alerta oficial.</p>
          </PriorityDrawer>

          <Suspense fallback={null}>
            {investigationOpen ? <DistrictInvestigation
              districtName={selected.name}
              neighborhoods={investigationNeighborhoods}
              evidence={investigationEvidence}
              year={investigationYear}
              years={occurrenceYears}
              category={investigationCategory}
              selectedCode={inspectedNeighborhoodCode}
              onYearChange={(year) => { if (year !== investigationYear) qa.emit({ event_name: "investigation_year_changed", feature_id: "district_investigation", year }); setInvestigationYear(year); setInspectedNeighborhoodCode(null); }}
              onCategoryChange={changeInvestigationCategory}
              onSelect={selectInvestigationNeighborhood}
              onCreateAction={(code) => openActionPanel(code)}
              onImport={importOccurrenceCsv}
              onClearImport={() => { importedYears.current.delete(investigationYear); window.localStorage.removeItem(`tyde-civil-defense-${investigationYear}`); setInvestigationEvidenceByYear((current) => ({ ...current, [investigationYear]: occurrenceSnapshots[investigationYear] })); setInvestigationRefresh((value) => value + 1); qa.emit({ event_name: "local_record_cleared", feature_id: "district_investigation", resource_kind: "csv", result_scope: "browser_local" }); }}
              onClose={() => { setInvestigationOpen(false); setInspectedNeighborhoodCode(null); }}
            /> : null}
            {communicationOpen ? <CommunicationPanel open neighborhoods={contextData.neighborhoods} defaultNeighborhood={territoryView === "neighborhood" ? selected.name : contextData.neighborhoods.find((item) => item.code === firstDistrictNeighborhood)?.name ?? ""} onAnalytics={qa.emit} newActionId={qa.actionId} onClose={() => setCommunicationOpen(false)} /> : null}
            {monitorOpen ? <LiveMonitor events={monitorEvents} generatedAt={contextData.metadata.generatedAt} sourceRefreshPending={refreshStatus === "loading"} onRefreshSources={() => refreshSources()} onClose={() => setMonitorOpen(false)} /> : null}
            {tideOpen ? <TidePanel snapshot={currentTide} events={tideEvents} source={tideSource} onClose={() => setTideOpen(false)} /> : null}
            {progressOpen ? <ProgressPanel selected={selected} priority={selectedPriority} generatedAt={contextData.metadata.generatedAt} storedCycles={storedCycles} onClose={() => setProgressOpen(false)} /> : null}
            {goalsOpen ? <GoalsPanel key={selected.code} selected={selected} priority={selectedPriority} onSaved={() => setMonitorEvents((current) => [{ id: `goal-${Date.now()}`, time: new Date().toISOString(), region: selected.name, message: `Status atualizado em: ${selected.name}. Metas territoriais revisadas.` }, ...current].slice(0, 40))} onAnalytics={qa.emit} newActionId={qa.actionId} onClose={() => setGoalsOpen(false)} /> : null}
            {actionPanelOpen ? <TerritorialActionsPanel key={`${actionScopeDistrictCode ?? "recife"}-${actionNeighborhoodCode ?? ""}`} districts={actionDistricts} neighborhoods={actionNeighborhoods} scopeDistrictCode={actionScopeDistrictCode} initialNeighborhoodCode={actionNeighborhoodCode} onChanged={(message, districtCode) => setMonitorEvents((current) => [{ id: `action-${Date.now()}-${Math.random()}`, time: new Date().toISOString(), region: actionDistricts.find((item) => item.code === districtCode)?.name ?? "Recife", message }, ...current].slice(0, 40))} onAnalytics={qa.emit} newActionId={qa.actionId} onClose={() => setActionPanelOpen(false)} /> : null}
          </Suspense>
        </section>
      </div>

      {tutorialOpen ? <DashboardTutorial onClose={() => setTutorialOpen(false)} onStepChanged={(step) => qa.emit({ event_name: "tutorial_step_changed", feature_id: "onboarding_reference", step_id: `step_${step}` })} /> : null}

      {sourcesOpen ? <div className="v2-provenance-layer">
        <button type="button" className="v2-provenance-backdrop" onClick={() => setSourcesOpen(false)} aria-label="Fechar fontes e limitações" />
        <aside className="v2-provenance-sheet" aria-label="Conexões, fontes, qualidade e limitações" data-testid="v2-sources-sheet">
          <header><div><span>Integrações</span><h2>Conexões de dados</h2></div><div className="v2-sheet-actions"><button type="button" className="v2-sheet-refresh" onClick={() => refreshSources()} disabled={refreshStatus === "loading"} aria-label="Atualizar todas as fontes"><RefreshCw size={16} className={refreshStatus === "loading" ? "is-spinning" : ""} /><span>Testar todas</span></button><button type="button" onClick={() => setSourcesOpen(false)} aria-label="Fechar fontes"><X size={18} /></button></div></header>
          <div className="v2-deploy-note"><Database size={17} /><div><strong>Atualização dos dados</strong><p>A chuva é consultada na APAC ao abrir o painel e a cada cinco minutos. Saneamento e histórico epidemiológico vêm das bases oficiais publicadas por período; o sincronizador confere a base diariamente.</p></div></div>
          <section className="v2-tyde-base" aria-label="Base pública Tyde">
            <span className="v2-source-title">Tyde como fonte</span>
            <div className="v2-tyde-base-content"><span className="v2-tyde-base-icon"><Braces size={18} /></span><div><strong>Base territorial consolidada</strong><p>{territoryView === "district" ? "Os 8 distritos são agregados a partir dos 94 bairros vinculados pela Prefeitura do Recife." : "Os 94 bairros, seus indicadores agregados, origem e versão metodológica podem ser consumidos em JSON."} Cada sincronização preserva um ciclo para comparação futura.</p><small>{storedCycles} {storedCycles === 1 ? "ciclo preservado" : "ciclos preservados"} neste navegador · histórico epidemiológico {selected.epidemiology.period.startYear}–{selected.epidemiology.period.endYear}</small></div></div>
            <a className="v2-base-download" href={`/api/public/${territoryView === "district" ? "districts" : "neighborhoods"}?download=1`} download><Download size={14} /> Baixar base atual</a>
            <a className="v2-base-endpoint" href={`/api/public/${territoryView === "district" ? "districts" : "neighborhoods"}`} target="_blank" rel="noreferrer"><code>/api/public/{territoryView === "district" ? "districts" : "neighborhoods"}</code><ExternalLink size={13} /></a>
            <p className="v2-base-privacy">Somente dados territoriais agregados. A Tyde mantém a atribuição das fontes originais e não publica registros pessoais.</p>
          </section>
          {rainfallStale ? <div className="v2-snapshot-warning"><FileClock size={18} /><div><strong>A chuva está desatualizada</strong><p>O último snapshot disponível não deve ser tratado como tempo real. Observação mais recente: {formatDate(selected.rainfall.observedAt)}.</p></div></div> : null}
          {lastCheckedAt ? <p className="v2-source-check-time">Fontes verificadas em {formatDate(lastCheckedAt)}. Acesso a um arquivo ou site não comprova dados recentes; os indicadores mantêm o último ciclo processado.</p> : null}
          <section><span className="v2-source-title">Conectores do ciclo atual</span>{activeSources.map((source) => { const check = sourceAvailability(source.id); return <div className="v2-source-row" key={source.label}><a href={source.url} target="_blank" rel="noreferrer"><span><strong>{source.label}</strong><small>{source.meta}</small></span><ExternalLink size={13} /></a><span className={`v2-source-state ${check?.state ?? (sourcesPending ? "checking" : "unchecked")}`}><i />{sourceStateLabel(check, sourcesPending)}</span><button type="button" onClick={() => refreshSources([source.id])} disabled={refreshStatus === "loading"}><PlugZap size={13} /> Testar</button></div>; })}</section>
          <section><span className="v2-source-title">Conectores preparados</span>{plannedSources.map((source) => { const check = sourceAvailability(source.id); return <div className="v2-source-row" key={source.label}><a href={source.url} target="_blank" rel="noreferrer"><span><strong>{source.label}</strong><small>{source.meta}</small></span><ExternalLink size={13} /></a><span className={`v2-source-state ${check?.state ?? (sourcesPending ? "checking" : "unchecked")}`}><i />{sourceStateLabel(check, sourcesPending)}</span><button type="button" onClick={() => refreshSources([source.id])} disabled={refreshStatus === "loading"}><PlugZap size={13} /> Testar</button></div>; })}</section>
          <div className="v2-method-note"><MapPinned size={16} /><p>{territoryView === "district" ? "No distrito, cobertura de saneamento é ponderada pelos domicílios; chuva interpolada é ponderada pela área dos bairros; registros epidemiológicos são somados e a taxa é recalculada pela população distrital. " : ""}O ranking atual usa 50% déficit de saneamento, 30% chuva em 24 h e 20% histórico epidemiológico. Indicadores, hipótese e pesos ainda precisam de validação com a Prefeitura. Maré é contexto municipal e não altera sozinha a ordem.</p></div>
          <p className="v2-data-gap">Lacuna documentada: {selected.epidemiology.dataGaps[0] ?? "nenhuma nesta base"}</p>
        </aside>
      </div> : null}
      <div className={`v2-refresh-feedback ${refreshStatus}`} role="status" aria-live="polite">
        <span>{refreshStatus === "loading" ? "Consultando as fontes oficiais…" : null}
          {refreshStatus === "success" ? "Verificação concluída. Confira a data e o estado de cada fonte." : null}
          {refreshStatus === "error" ? "Não foi possível obter a leitura atual da APAC. O último dado válido foi mantido." : null}</span>
        {refreshStatus !== "idle" ? <button type="button" onClick={() => setRefreshStatus("idle")} aria-label="Fechar aviso de atualização"><X size={15} /></button> : null}
      </div>
    </main>
  );
}

export default TydeV2;
