"use client";

import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Bell,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  CloudRain,
  CloudSun,
  Droplets,
  Filter,
  Gauge,
  HeartPulse,
  Home,
  Info,
  Layers3,
  Leaf,
  LocateFixed,
  Map,
  MapPin,
  MessageSquareWarning,
  Navigation,
  Plus,
  RefreshCcw,
  Route,
  Search,
  Send,
  ShieldCheck,
  Siren,
  Sparkles,
  Stethoscope,
  ThermometerSun,
  Trash2,
  Upload,
  UserRound,
  Users,
  Waves,
  X,
} from "lucide-react";
import Image from "next/image";
import { ChangeEvent, useEffect, useMemo, useState } from "react";
import { calculateRisk, regions as domainRegions } from "./data";

type ViewId = "overview" | "map" | "alerts" | "operations";
type ScenarioId = "stable" | "rain" | "postFlood";
type LayerId = "integrated" | "flood" | "health" | "vulnerability";
type Severity = "Baixo" | "Atenção" | "Alto" | "Crítico";
type ReportStatus = "Novo" | "Validado" | "Em atendimento" | "Resolvido";

type Region = {
  id: string;
  name: string;
  people: number;
  base: number;
  rain: number;
  sanitation: number;
  health: number;
  reports: number;
  trend: number;
  factors: string[];
  distance: string;
  unit: string;
  mapClass: string;
};

type CommunityReport = {
  id: string;
  category: string;
  region: string;
  place: string;
  severity: "Moderada" | "Alta" | "Crítica";
  status: ReportStatus;
  time: string;
  reporter: string;
  description: string;
  photo?: string;
  isNew?: boolean;
};

const scenarios: Record<ScenarioId, { label: string; short: string; rain: string; next: string; delta: number; icon: typeof CloudSun }> = {
  stable: { label: "Tempo estável", short: "Estável", rain: "8 mm", next: "2 mm", delta: -13, icon: CloudSun },
  rain: { label: "Chuva intensa", short: "Chuva", rain: "76 mm", next: "38 mm", delta: 13, icon: CloudRain },
  postFlood: { label: "Pós-enchente", short: "Pós-enchente", rain: "112 mm", next: "6 mm", delta: 20, icon: Waves },
};

const regions: Region[] = [
  { id: "canal", name: "Vila do Canal", people: 18400, base: 65, rain: 88, sanitation: 72, health: 69, reports: 7, trend: 18, factors: ["Chuva acumulada acima do limiar", "7 reportes nas últimas 3h", "Drenagem urbana insuficiente"], distance: "850 m", unit: "UBS Vila Esperança", mapClass: "region-canal" },
  { id: "esperanca", name: "Jardim Esperança", people: 22600, base: 51, rain: 63, sanitation: 68, health: 54, reports: 4, trend: 11, factors: ["Aumento de focos de água parada", "Vulnerabilidade sanitária elevada", "Chuva prevista nas próximas 2h"], distance: "1,4 km", unit: "UBS Jardim Esperança", mapClass: "region-esperanca" },
  { id: "alto", name: "Alto das Flores", people: 12100, base: 28, rain: 34, sanitation: 29, health: 31, reports: 1, trend: -4, factors: ["Boa capacidade de drenagem", "Baixa densidade de reportes", "Cota de elevação favorável"], distance: "2,1 km", unit: "Clínica da Família Alto", mapClass: "region-alto" },
  { id: "nova", name: "Nova Aurora", people: 15300, base: 43, rain: 55, sanitation: 47, health: 52, reports: 3, trend: 7, factors: ["Chuva moderada persistente", "3 reportes comunitários", "Casos de dengue em observação"], distance: "2,8 km", unit: "UBS Nova Aurora", mapClass: "region-nova" },
  { id: "parque", name: "Parque das Águas", people: 9800, base: 57, rain: 75, sanitation: 38, health: 43, reports: 5, trend: 14, factors: ["Proximidade do curso d’água", "Elevação do nível do canal", "5 ocorrências recentes"], distance: "3,2 km", unit: "Posto Parque das Águas", mapClass: "region-parque" },
  { id: "centro", name: "Centro Cívico", people: 30700, base: 35, rain: 48, sanitation: 24, health: 37, reports: 2, trend: 3, factors: ["Alta impermeabilização do solo", "Fluxo intenso de pessoas", "Drenagem em funcionamento"], distance: "4,1 km", unit: "Hospital Municipal", mapClass: "region-centro" },
];

const domainRegionIds: Record<string, string> = {
  canal: "jardim-das-aguas",
  esperanca: "morro-do-sol",
  alto: "parque-das-mangueiras",
  nova: "nova-aurora",
  parque: "porto-verde",
  centro: "vila-esperanca",
};

const initialReports: CommunityReport[] = [
  { id: "TYD-2047", category: "Água parada", region: "Vila do Canal", place: "Rua das Palmeiras, 112", severity: "Alta", status: "Novo", time: "há 12 min", reporter: "Morador verificado", description: "Água acumulada em terreno ao lado de residências." },
  { id: "TYD-2046", category: "Esgoto a céu aberto", region: "Jardim Esperança", place: "Travessa Norte", severity: "Crítica", status: "Validado", time: "há 28 min", reporter: "ACS Marina", description: "Extravasamento próximo à escola municipal." },
  { id: "TYD-2045", category: "Alagamento", region: "Parque das Águas", place: "Av. do Canal", severity: "Crítica", status: "Em atendimento", time: "há 41 min", reporter: "Defesa Civil", description: "Via parcialmente bloqueada; equipe em deslocamento." },
  { id: "TYD-2044", category: "Entulho", region: "Nova Aurora", place: "Rua do Ipê, 86", severity: "Moderada", status: "Validado", time: "há 1h", reporter: "Relato comunitário", description: "Entulho obstruindo parte da boca de lobo." },
];

const navItems: { id: ViewId; label: string; icon: typeof Home }[] = [
  { id: "overview", label: "Visão geral", icon: Home },
  { id: "map", label: "Mapa", icon: Map },
  { id: "alerts", label: "Alertas", icon: Bell },
  { id: "operations", label: "Operações", icon: ShieldCheck },
];

const layers: { id: LayerId; label: string }[] = [
  { id: "integrated", label: "Risco integrado" },
  { id: "flood", label: "Alagamento" },
  { id: "health", label: "Saúde" },
  { id: "vulnerability", label: "Vulnerabilidade" },
];

const categories = [
  { id: "Água parada", icon: Droplets, copy: "Possível foco de mosquito" },
  { id: "Alagamento", icon: Waves, copy: "Via ou residência afetada" },
  { id: "Esgoto a céu aberto", icon: AlertTriangle, copy: "Contato com água contaminada" },
  { id: "Entulho", icon: Trash2, copy: "Resíduos e drenagem obstruída" },
  { id: "Outro risco", icon: MessageSquareWarning, copy: "Outro problema ambiental" },
];

function clamp(value: number) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function severityFor(score: number): Severity {
  if (score >= 82) return "Crítico";
  if (score >= 62) return "Alto";
  if (score >= 38) return "Atenção";
  return "Baixo";
}

function severityKey(score: number) {
  if (score >= 82) return "critical";
  if (score >= 62) return "high";
  if (score >= 38) return "attention";
  return "low";
}

function scoreFor(region: Region, scenario: ScenarioId, extraReports = 0, layer: LayerId = "integrated") {
  const domainRegion = domainRegions.find((item) => item.id === domainRegionIds[region.id]);
  if (!domainRegion) return clamp(region.base + scenarios[scenario].delta + Math.min(extraReports * 2, 8));

  const scenarioReports = domainRegion.scenarioMetrics[scenario].reports + extraReports;
  const result = calculateRisk(domainRegion, scenario, scenarioReports);
  if (layer === "integrated") return result.score;

  const values = Object.fromEntries(result.factors.map((factor) => [factor.key, factor.value]));
  if (layer === "flood") return clamp(values.clima ?? result.score);
  if (layer === "health") return clamp(values.saude ?? result.score);
  return clamp(((values.territorio ?? result.score) + (values.saneamento ?? result.score)) / 2);
}

function factorsFor(region: Region, scenario: ScenarioId, extraReports = 0) {
  const domainRegion = domainRegions.find((item) => item.id === domainRegionIds[region.id]);
  if (!domainRegion) return region.factors;
  const result = calculateRisk(domainRegion, scenario, domainRegion.scenarioMetrics[scenario].reports + extraReports);
  return [...result.factors]
    .sort((a, b) => b.contribution - a.contribution)
    .slice(0, 3)
    .map((factor) => factor.explanation);
}

function TydeMark({ small = false }: { small?: boolean }) {
  return (
    <div className={`brand-mark ${small ? "brand-mark-small" : ""}`} aria-hidden="true">
      <span className="brand-wave wave-one" />
      <span className="brand-wave wave-two" />
      <span className="brand-dot" />
    </div>
  );
}

function RiskPill({ score, compact = false }: { score: number; compact?: boolean }) {
  const level = severityFor(score);
  const key = severityKey(score);
  return (
    <span className={`risk-pill risk-${key} ${compact ? "risk-pill-compact" : ""}`}>
      <span className="risk-pulse" />
      {level}{!compact && ` · ${score}`}
    </span>
  );
}

function CityMap({
  scenario,
  layer,
  selectedId,
  onSelect,
  reports,
  compact = false,
}: {
  scenario: ScenarioId;
  layer: LayerId;
  selectedId: string;
  onSelect: (region: Region) => void;
  reports: CommunityReport[];
  compact?: boolean;
}) {
  return (
    <div className={`city-map ${compact ? "city-map-compact" : ""}`} data-testid="risk-map">
      <div className="topo-lines" aria-hidden="true" />
      <div className="river river-main" aria-hidden="true" />
      <div className="river river-branch" aria-hidden="true" />
      <div className="road road-one" aria-hidden="true" />
      <div className="road road-two" aria-hidden="true" />
      <div className="road road-three" aria-hidden="true" />
      {regions.map((region) => {
        const extra = reports.filter((report) => report.region === region.name && report.isNew).length;
        const score = scoreFor(region, scenario, extra, layer);
        return (
          <button
            key={region.id}
            type="button"
            className={`map-region ${region.mapClass} score-${severityKey(score)} ${selectedId === region.id ? "is-selected" : ""}`}
            onClick={() => onSelect(region)}
            aria-label={`${region.name}: risco ${severityFor(score)}, índice ${score}`}
            data-region={region.id}
          >
            <span className="region-label">{region.name}</span>
            <span className="region-score">{score}</span>
          </button>
        );
      })}
      <div className="map-marker marker-one" title="Reporte de alagamento"><Waves size={14} /></div>
      <div className="map-marker marker-two" title="Reporte de água parada"><Droplets size={14} /></div>
      <div className="map-marker marker-three" title="Unidade de saúde"><Stethoscope size={14} /></div>
      {reports.some((report) => report.isNew) && <div className="map-marker marker-new"><span className="marker-ring" /><Plus size={14} /></div>}
      <div className="map-user"><Navigation size={13} /><span>Você</span></div>
      {!compact && (
        <div className="map-legend" aria-label="Legenda do mapa">
          <span><i className="legend-dot legend-low" />Baixo</span>
          <span><i className="legend-dot legend-attention" />Atenção</span>
          <span><i className="legend-dot legend-high" />Alto</span>
          <span><i className="legend-dot legend-critical" />Crítico</span>
        </div>
      )}
      <div className="map-attribution">Cidade demonstrativa · dados simulados</div>
    </div>
  );
}

export default function HomePage() {
  const [view, setView] = useState<ViewId>("overview");
  const [scenario, setScenario] = useState<ScenarioId>("rain");
  const [layer, setLayer] = useState<LayerId>("integrated");
  const [selectedRegionId, setSelectedRegionId] = useState("canal");
  const [reports, setReports] = useState<CommunityReport[]>(initialReports);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportStep, setReportStep] = useState(1);
  const [reportCategory, setReportCategory] = useState("Água parada");
  const [reportSeverity, setReportSeverity] = useState<CommunityReport["severity"]>("Alta");
  const [reportDescription, setReportDescription] = useState("");
  const [photoPreview, setPhotoPreview] = useState("");
  const [locationConfirmed, setLocationConfirmed] = useState(false);
  const [locationError, setLocationError] = useState(false);
  const [toast, setToast] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("Todos");

  useEffect(() => {
    const hydration = window.setTimeout(() => {
      try {
        const saved = localStorage.getItem("tyde-community-reports");
        if (saved) setReports([...JSON.parse(saved), ...initialReports]);
      } catch {
        localStorage.removeItem("tyde-community-reports");
      }
    }, 0);
    return () => window.clearTimeout(hydration);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [view]);

  const selectedRegion = regions.find((item) => item.id === selectedRegionId) ?? regions[0];
  const extraReports = reports.filter((item) => item.region === selectedRegion.name && item.isNew).length;
  const selectedScore = scoreFor(selectedRegion, scenario, extraReports, layer);
  const selectedFactors = factorsFor(selectedRegion, scenario, extraReports);
  const cityScore = Math.round(regions.reduce((total, region) => total + scoreFor(region, scenario, reports.filter((item) => item.region === region.name && item.isNew).length, layer), 0) / regions.length);
  const criticalRegions = regions.filter((region) => scoreFor(region, scenario, 0, layer) >= 82).length;
  const activeReports = reports.filter((report) => report.status !== "Resolvido").length;

  const filteredReports = useMemo(() => reports.filter((report) => {
    const matchesSearch = `${report.id} ${report.category} ${report.region} ${report.place}`.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === "Todos" || report.status === statusFilter;
    return matchesSearch && matchesStatus;
  }), [reports, search, statusFilter]);

  function selectRegion(region: Region) {
    setSelectedRegionId(region.id);
    if (view === "overview") setView("map");
  }

  function openReport() {
    setReportStep(1);
    setReportOpen(true);
  }

  function resetReport() {
    setReportOpen(false);
    setReportStep(1);
    setReportCategory("Água parada");
    setReportSeverity("Alta");
    setReportDescription("");
    setPhotoPreview("");
    setLocationConfirmed(false);
    setLocationError(false);
  }

  function handlePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setPhotoPreview(String(reader.result));
    reader.readAsDataURL(file);
  }

  function confirmLocation() {
    setLocationError(false);
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        () => {
          setLocationConfirmed(true);
          setLocationError(false);
        },
        () => {
          setLocationConfirmed(false);
          setLocationError(true);
          setToast(`Localização não permitida. ${selectedRegion.name} seguirá como referência manual.`);
        },
        { timeout: 3500 },
      );
    } else {
      setLocationError(true);
      setToast(`Geolocalização indisponível. ${selectedRegion.name} seguirá como referência manual.`);
    }
  }

  function submitReport() {
    const reportNumber = 2048 + reports.filter((item) => item.isNew).length;
    const newReport: CommunityReport = {
      id: `TYD-${reportNumber}`,
      category: reportCategory,
      region: selectedRegion.name,
      place: "Próximo à sua localização",
      severity: reportSeverity,
      status: "Novo",
      time: "agora",
      reporter: "Você · relato comunitário",
      description: reportDescription || "Ponto de risco enviado pela comunidade para validação.",
      photo: photoPreview,
      isNew: true,
    };
    const next = [newReport, ...reports];
    setReports(next);
    try {
      localStorage.setItem("tyde-community-reports", JSON.stringify(next.filter((item) => item.isNew)));
    } catch {
      // A experiência continua utilizável mesmo se o navegador limitar o armazenamento.
    }
    setToast(`${newReport.id} recebido. O risco local foi atualizado.`);
    resetReport();
    setView("map");
  }

  function cycleStatus(reportId: string) {
    const order: ReportStatus[] = ["Novo", "Validado", "Em atendimento", "Resolvido"];
    const next = reports.map((report) => {
      if (report.id !== reportId) return report;
      const current = order.indexOf(report.status);
      return { ...report, status: order[Math.min(current + 1, order.length - 1)] };
    });
    setReports(next);
    try {
      localStorage.setItem("tyde-community-reports", JSON.stringify(next.filter((item) => item.isNew)));
    } catch {}
    setToast("Status atualizado. A comunidade já pode acompanhar a resposta.");
  }

  function restoreDemo() {
    localStorage.removeItem("tyde-community-reports");
    setReports(initialReports);
    setScenario("rain");
    setSelectedRegionId("canal");
    setToast("Demonstração restaurada.");
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-lockup">
          <TydeMark />
          <div><strong>tyde</strong><span>inteligência urbana</span></div>
        </div>
        <nav className="side-nav" aria-label="Navegação principal">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button key={item.id} type="button" className={view === item.id ? "active" : ""} onClick={() => setView(item.id)} data-testid={`nav-${item.id}`}>
                <Icon size={19} /><span>{item.label}</span>
                {item.id === "alerts" && <i className="nav-badge">3</i>}
              </button>
            );
          })}
        </nav>
        <button type="button" className="report-side-cta" onClick={openReport}><Plus size={20} /><span>Novo reporte</span></button>
        <div className="sidebar-bottom">
          <div className="demo-profile"><span className="avatar"><UserRound size={17} /></span><span><strong>Modo demonstração</strong><small>Vila do Canal</small></span><ChevronRight size={16} /></div>
          <button className="restore-button" type="button" onClick={restoreDemo}><RefreshCcw size={15} />Restaurar dados</button>
        </div>
      </aside>

      <header className="topbar">
        <div className="mobile-brand"><TydeMark small /><strong>tyde</strong></div>
        <button type="button" className="location-button" onClick={() => setView("map")}>
          <span className="location-icon"><MapPin size={17} /></span>
          <span><small>Sua região</small><strong>{selectedRegion.name}</strong></span>
          <ChevronDown size={16} />
        </button>
        <div className="topbar-actions">
          <span className="demo-badge"><span className="live-dot" />Dados simulados</span>
          <button type="button" className="icon-button" aria-label="Abrir alertas" onClick={() => setView("alerts")}><Bell size={19} /><span className="notification-dot" /></button>
          <button type="button" className="profile-button" aria-label="Perfil de demonstração">AT</button>
        </div>
      </header>

      <main className="main-content">
        <div className="scenario-bar" aria-label="Simulador de cenário">
          <span className="scenario-label"><Sparkles size={15} />Simular cenário</span>
          <div className="scenario-options">
            {(Object.keys(scenarios) as ScenarioId[]).map((id) => {
              const ScenarioIcon = scenarios[id].icon;
              return <button type="button" key={id} data-short={scenarios[id].short} className={scenario === id ? "active" : ""} onClick={() => { setScenario(id); setToast(`Cenário “${scenarios[id].label}” aplicado ao território.`); }}><ScenarioIcon size={15} /><span>{scenarios[id].label}</span></button>;
            })}
          </div>
          <span className="updated-label">Atualizado agora</span>
        </div>

        {view === "overview" && (
          <section className="view view-overview" aria-labelledby="overview-title">
            <div className="hero-card">
              <Image src="/tyde-urban-intelligence.png" alt="Vista urbana após chuva com agentes comunitários analisando áreas de risco" fill priority unoptimized sizes="(max-width: 900px) 100vw, calc(100vw - 300px)" />
              <div className="hero-overlay" />
              <div className="hero-content">
                <span className="eyebrow"><span className="live-dot" />Monitoramento preventivo</span>
                <h1 id="overview-title">O risco antes<br />do impacto.</h1>
                <p>Clima, saúde e voz da comunidade transformados em ação no território.</p>
                <div className="hero-actions">
                  <button type="button" className="button button-primary" onClick={() => setView("map")}>Explorar o mapa<ArrowUpRight size={17} /></button>
                  <button type="button" className="button button-glass" onClick={openReport}><Plus size={17} />Reportar um risco</button>
                </div>
              </div>
              <div className="hero-risk-card">
                <div className="risk-card-top"><span>Agora, no seu entorno</span><RiskPill score={selectedScore} /></div>
                <div className="risk-number"><strong>{selectedScore}</strong><span>/100<br />índice integrado</span></div>
                <div className="risk-progress"><span style={{ width: `${selectedScore}%` }} /></div>
                <p><AlertTriangle size={16} />{selectedFactors[0]}</p>
                <button type="button" onClick={() => setView("map")}>Entender este risco<ChevronRight size={16} /></button>
              </div>
            </div>

            <div className="signal-strip">
              <div className="signal-item"><span className="signal-icon rain"><CloudRain size={20} /></span><span><small>Chuva acumulada · 24h</small><strong>{scenarios[scenario].rain}</strong></span><em className={scenario === "stable" ? "trend-down" : "trend-up"}>{scenario === "stable" ? "−18%" : "+34%"}</em></div>
              <div className="signal-item"><span className="signal-icon forecast"><Waves size={20} /></span><span><small>Previsão · próximas 6h</small><strong>{scenarios[scenario].next}</strong></span><em>{scenario === "rain" ? "Pico em 2h" : "Em queda"}</em></div>
              <div className="signal-item"><span className="signal-icon temperature"><ThermometerSun size={20} /></span><span><small>Sensação térmica</small><strong>31°</strong></span><em>Umidade 84%</em></div>
              <div className="signal-item"><span className="signal-icon reports"><Users size={20} /></span><span><small>Reportes próximos</small><strong>{selectedRegion.reports + extraReports}</strong></span><em className="trend-up">{extraReports ? `+${extraReports} agora` : "+3 em 2h"}</em></div>
            </div>

            <div className="overview-grid">
              <article className="card map-overview-card">
                <div className="card-header"><div><span className="section-kicker">Leitura territorial</span><h2>Risco por região</h2></div><button type="button" className="text-button" onClick={() => setView("map")}>Abrir mapa<ArrowUpRight size={16} /></button></div>
                <CityMap scenario={scenario} layer={layer} selectedId={selectedRegionId} onSelect={selectRegion} reports={reports} compact />
                <div className="map-card-footer"><span><i className="legend-dot legend-critical" />{criticalRegions || 1} região crítica</span><span><i className="legend-dot legend-high" />2 em atenção alta</span><span className="city-score"><Gauge size={15} />Índice da cidade <strong>{cityScore}</strong></span></div>
              </article>

              <article className="card actions-card">
                <div className="card-header"><div><span className="section-kicker">Orientação personalizada</span><h2>O que fazer agora</h2></div><span className="action-safe"><ShieldCheck size={15} />Para sua região</span></div>
                <div className="action-list">
                  <div className="action-row important"><span className="action-number">01</span><span><strong>Evite a Av. do Canal</strong><small>Há acúmulo de água e baixa visibilidade na via.</small></span><Route size={19} /></div>
                  <div className="action-row"><span className="action-number">02</span><span><strong>Não toque na água da enchente</strong><small>Ela pode estar contaminada com urina de animais e esgoto.</small></span><Droplets size={19} /></div>
                  <div className="action-row"><span className="action-number">03</span><span><strong>Revise seu quintal após a chuva</strong><small>Elimine recipientes com água parada quando for seguro.</small></span><Leaf size={19} /></div>
                </div>
                <button type="button" className="button button-soft" onClick={() => setView("alerts")}>Ver todas as orientações<ChevronRight size={16} /></button>
              </article>
            </div>

            <div className="bottom-grid">
              <article className="card alert-preview-card">
                <div className="card-header"><div><span className="section-kicker">Central de alertas</span><h2>Movimentos recentes</h2></div><button type="button" className="text-button" onClick={() => setView("alerts")}>Ver todos<ChevronRight size={16} /></button></div>
                <div className="mini-alert-list">
                  <button type="button" onClick={() => setView("map")}><span className="mini-alert-icon critical"><Siren size={18} /></span><span><strong>Alagamento em progressão</strong><small>Vila do Canal · tendência de aumento em 2h</small></span><RiskPill score={86} compact /></button>
                  <button type="button" onClick={() => setView("map")}><span className="mini-alert-icon health"><HeartPulse size={18} /></span><span><strong>Prevenção pós-chuva</strong><small>Jardim Esperança · risco sanitário elevado</small></span><RiskPill score={68} compact /></button>
                </div>
              </article>
              <article className="card community-card">
                <div className="community-visual"><span className="community-dot dot-one" /><span className="community-dot dot-two" /><span className="community-dot dot-three" /><span className="community-core"><Users size={23} /></span></div>
                <div><span className="section-kicker">Inteligência comunitária</span><h2>Cada reporte protege o entorno.</h2><p>Moradores, ACS e gestão pública enxergam a mesma situação e acompanham a resposta.</p></div>
                <button type="button" className="button button-dark" onClick={openReport}>Fazer um reporte<Send size={16} /></button>
              </article>
            </div>
          </section>
        )}

        {view === "map" && (
          <section className="view map-view" aria-labelledby="map-title">
            <div className="view-heading"><div><span className="section-kicker">Território vivo</span><h1 id="map-title">Mapa de risco integrado</h1><p>Selecione uma região para entender o risco e as ações recomendadas.</p></div><button type="button" className="button button-primary" onClick={openReport}><Plus size={17} />Reportar neste mapa</button></div>
            <div className="map-workspace">
              <div className="map-main-panel">
                <div className="map-toolbar">
                  <div className="layer-control"><Layers3 size={16} />{layers.map((item) => <button type="button" key={item.id} className={layer === item.id ? "active" : ""} onClick={() => setLayer(item.id)}>{item.label}</button>)}</div>
                  <button type="button" className="locate-button" onClick={() => setSelectedRegionId("canal")}><LocateFixed size={16} /><span>Perto de mim</span></button>
                </div>
                <CityMap scenario={scenario} layer={layer} selectedId={selectedRegionId} onSelect={(region) => setSelectedRegionId(region.id)} reports={reports} />
                <div className="rain-timeline"><span><CloudRain size={16} />Chuva nas próximas horas</span>{[12, 28, 56, 88, 72, 42].map((value, index) => <div className="rain-hour" key={index}><i style={{ height: `${value}%` }} /><small>{index * 2}h</small></div>)}<strong>{scenario === "rain" ? "Pico previsto às 22h" : "Tendência de queda"}</strong></div>
              </div>
              <aside className="region-panel">
                <div className="region-panel-header"><span className="section-kicker">Região selecionada</span><h2>{selectedRegion.name}</h2><p><MapPin size={14} />{selectedRegion.distance} da sua localização</p></div>
                <div className="region-risk-summary"><div><span>Risco {layer === "integrated" ? "integrado" : layers.find((item) => item.id === layer)?.label.toLowerCase()}</span><strong>{selectedScore}<small>/100</small></strong></div><RiskPill score={selectedScore} compact /></div>
                <div className="risk-meter"><span style={{ width: `${selectedScore}%` }} /></div>
                <div className="trend-callout"><Activity size={18} /><span><strong>{selectedRegion.trend > 0 ? `+${selectedRegion.trend}% nas próximas 3h` : "Tendência de redução"}</strong><small>com o cenário {scenarios[scenario].label.toLowerCase()}</small></span></div>
                <div className="why-risk"><h3>Por que este risco?</h3>{selectedFactors.map((factor, index) => <div key={factor}><span>{index + 1}</span><p>{factor}</p></div>)}</div>
                <div className="region-stats"><div><small>Moradores expostos</small><strong>{selectedRegion.people.toLocaleString("pt-BR")}</strong></div><div><small>Reportes ativos</small><strong>{selectedRegion.reports + extraReports}</strong></div></div>
                <div className="nearest-unit"><span className="unit-icon"><Stethoscope size={18} /></span><span><small>Apoio mais próximo</small><strong>{selectedRegion.unit}</strong><em>{selectedRegion.distance} · aberto agora</em></span><ChevronRight size={17} /></div>
                <button type="button" className="button button-primary button-full" onClick={() => setView("alerts")}>Ver orientações desta região<ArrowUpRight size={17} /></button>
              </aside>
            </div>
          </section>
        )}

        {view === "alerts" && (
          <section className="view alerts-view" aria-labelledby="alerts-title">
            <div className="view-heading"><div><span className="section-kicker">Comunicação que vira ação</span><h1 id="alerts-title">Alertas e orientações</h1><p>Prioridades para agora, próximas horas e prevenção sanitária.</p></div><span className="alert-count"><Bell size={17} />3 alertas ativos</span></div>
            <div className="alerts-layout">
              <div className="alert-feed">
                <div className="feed-section-title"><span>Agora</span><i>2</i></div>
                <article className="full-alert critical-alert"><div className="full-alert-icon"><Siren size={24} /></div><div className="full-alert-content"><div><span className="alert-tag">Risco crítico · {selectedRegion.distance}</span><span className="alert-time"><Clock3 size={14} />há 6 min</span></div><h2>Alagamento em progressão na Vila do Canal</h2><p>Chuva acumulada elevada, elevação do canal e novos reportes indicam risco crescente nas próximas duas horas.</p><div className="alert-action"><Route size={18} /><span><strong>Ação recomendada</strong><small>Evite a Av. do Canal e nunca atravesse uma área inundada.</small></span></div><button type="button" className="text-button light" onClick={() => setView("map")}>Ver área afetada no mapa<ArrowUpRight size={16} /></button></div></article>
                <article className="full-alert health-alert"><div className="full-alert-icon"><HeartPulse size={24} /></div><div className="full-alert-content"><div><span className="alert-tag">Risco sanitário alto</span><span className="alert-time"><Clock3 size={14} />há 18 min</span></div><h2>Evite contato com água contaminada</h2><p>Há reportes de esgoto extravasado no Jardim Esperança. Crianças, gestantes e idosos exigem atenção redobrada.</p><div className="alert-action"><ShieldCheck size={18} /><span><strong>Se houve contato</strong><small>Lave a pele com água limpa e sabão. Em caso de febre, procure uma UBS.</small></span></div></div></article>
                <div className="feed-section-title"><span>Próximas horas</span><i>1</i></div>
                <article className="full-alert rain-alert"><div className="full-alert-icon"><CloudRain size={24} /></div><div className="full-alert-content"><div><span className="alert-tag">Previsão · janela de 6h</span><span className="alert-time"><Clock3 size={14} />atualizado agora</span></div><h2>Novo núcleo de chuva se aproxima pelo oeste</h2><p>Pico estimado em duas horas. Os bairros Vila do Canal e Parque das Águas pedem maior atenção.</p></div></article>
              </div>
              <aside className="preparedness-card">
                <span className="preparedness-icon"><ClipboardCheck size={23} /></span><span className="section-kicker">Plano pessoal</span><h2>Você está preparado?</h2><p>Um checklist simples reduz sua exposição antes que o risco aumente.</p>
                <label><input type="checkbox" defaultChecked /><span><Check size={14} />Rotas seguras identificadas</span></label>
                <label><input type="checkbox" /><span><Check size={14} />Documentos em local protegido</span></label>
                <label><input type="checkbox" /><span><Check size={14} />Água potável reservada</span></label>
                <label><input type="checkbox" defaultChecked /><span><Check size={14} />Contato da família atualizado</span></label>
                <div className="preparedness-score"><span><strong>50%</strong><small>do plano completo</small></span><div><i style={{ width: "50%" }} /></div></div>
                <div className="emergency-help"><Building2 size={19} /><span><small>Ponto de apoio mais próximo</small><strong>Escola Municipal Horizonte</strong><em>1,1 km · capacidade disponível</em></span></div>
              </aside>
            </div>
          </section>
        )}

        {view === "operations" && (
          <section className="view operations-view" aria-labelledby="operations-title">
            <div className="view-heading"><div><span className="section-kicker operational-kicker">Visão operacional</span><h1 id="operations-title">Prioridades do território</h1><p>Sinais comunitários e ambientais organizados para uma resposta mais rápida.</p></div><span className="operation-mode"><span className="live-dot" />Sala de situação ativa</span></div>
            <div className="operations-kpis">
              <article><span className="kpi-icon critical"><Siren size={20} /></span><span><small>Regiões críticas</small><strong>{criticalRegions || 1}</strong><em>+1 nas últimas 2h</em></span></article>
              <article><span className="kpi-icon reports"><MessageSquareWarning size={20} /></span><span><small>Reportes ativos</small><strong>{activeReports}</strong><em>{reports.filter((item) => item.status === "Novo").length} aguardam triagem</em></span></article>
              <article><span className="kpi-icon service"><Users size={20} /></span><span><small>Em atendimento</small><strong>{reports.filter((item) => item.status === "Em atendimento").length}</strong><em>3 equipes em campo</em></span></article>
              <article><span className="kpi-icon timing"><Clock3 size={20} /></span><span><small>Tempo médio de resposta</small><strong>24<small>min</small></strong><em className="positive">−8 min esta semana</em></span></article>
            </div>
            <div className="operations-grid">
              <article className="card ops-map-card"><div className="card-header"><div><span className="section-kicker">Risco integrado</span><h2>Hotspots prioritários</h2></div><button type="button" className="filter-button"><Filter size={15} />Todas as camadas<ChevronDown size={14} /></button></div><CityMap scenario={scenario} layer="integrated" selectedId={selectedRegionId} onSelect={(region) => setSelectedRegionId(region.id)} reports={reports} compact /><div className="hotspot-ranking">{regions.slice().sort((a, b) => scoreFor(b, scenario) - scoreFor(a, scenario)).slice(0, 3).map((region, index) => <button type="button" key={region.id} onClick={() => setSelectedRegionId(region.id)}><span className="rank">0{index + 1}</span><span><strong>{region.name}</strong><small>{region.people.toLocaleString("pt-BR")} pessoas potencialmente expostas</small></span><RiskPill score={scoreFor(region, scenario)} compact /></button>)}</div></article>
              <article className="card ops-queue-card">
                <div className="card-header"><div><span className="section-kicker">Triagem operacional</span><h2>Fila de ocorrências</h2></div><span className="queue-count">{filteredReports.length}</span></div>
                <div className="queue-tools"><label><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar ocorrência" /></label><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filtrar por status"><option>Todos</option><option>Novo</option><option>Validado</option><option>Em atendimento</option><option>Resolvido</option></select></div>
                <div className="incident-list">{filteredReports.map((report) => <article className={`incident-item ${report.isNew ? "incident-new" : ""}`} key={report.id}><div className={`incident-thumb thumb-${report.category.toLowerCase().replaceAll(" ", "-")}`} style={report.photo ? { backgroundImage: `url(${report.photo})` } : undefined}>{!report.photo && (report.category === "Alagamento" ? <Waves size={20} /> : report.category === "Água parada" ? <Droplets size={20} /> : report.category === "Entulho" ? <Trash2 size={20} /> : <AlertTriangle size={20} />)}</div><div className="incident-main"><div><span className={`status status-${report.status.toLowerCase().replaceAll(" ", "-")}`}>{report.status}</span><small>{report.time}</small></div><strong>{report.category}</strong><p>{report.region} · {report.place}</p><footer><span>{report.id}</span>{report.status !== "Resolvido" ? <button type="button" onClick={() => cycleStatus(report.id)}>Avançar status<ChevronRight size={14} /></button> : <span className="resolved"><CheckCircle2 size={14} />Concluído</span>}</footer></div></article>)}</div>
              </article>
            </div>
          </section>
        )}
      </main>

      <nav className="mobile-nav" aria-label="Navegação móvel">
        <button type="button" className={view === "overview" ? "active" : ""} onClick={() => setView("overview")}><Home size={19} /><span>Início</span></button>
        <button type="button" className={view === "map" ? "active" : ""} onClick={() => setView("map")}><Map size={19} /><span>Mapa</span></button>
        <button type="button" className="mobile-report" onClick={openReport}><Plus size={23} /><span>Reportar</span></button>
        <button type="button" className={view === "alerts" ? "active" : ""} onClick={() => setView("alerts")}><Bell size={19} /><span>Alertas</span></button>
        <button type="button" className={view === "operations" ? "active" : ""} onClick={() => setView("operations")}><ShieldCheck size={19} /><span>Operações</span></button>
      </nav>

      {reportOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.currentTarget === event.target) resetReport(); }}>
          <section className="report-modal" role="dialog" aria-modal="true" aria-labelledby="report-title" data-testid="report-dialog">
            <header><button type="button" className="icon-button" onClick={reportStep === 1 ? resetReport : () => setReportStep(reportStep - 1)} aria-label={reportStep === 1 ? "Fechar" : "Voltar"}>{reportStep === 1 ? <X size={19} /> : <ArrowLeft size={19} />}</button><div><span>Reporte comunitário</span><strong id="report-title">{reportStep === 1 ? "O que você encontrou?" : reportStep === 2 ? "Onde e como está?" : "Confirme seu reporte"}</strong></div><span className="step-label">{reportStep}/3</span></header>
            <div className="step-progress"><i className={reportStep >= 1 ? "done" : ""} /><i className={reportStep >= 2 ? "done" : ""} /><i className={reportStep >= 3 ? "done" : ""} /></div>
            {reportStep === 1 && <div className="report-step"><p className="step-intro">Escolha a categoria mais próxima. Uma equipe poderá ajustá-la depois.</p><div className="category-grid">{categories.map((category) => { const Icon = category.icon; return <button type="button" key={category.id} className={reportCategory === category.id ? "selected" : ""} onClick={() => setReportCategory(category.id)}><span><Icon size={22} /></span><strong>{category.id}</strong><small>{category.copy}</small><i><Check size={13} /></i></button>; })}</div><button type="button" className="button button-primary button-full" onClick={() => setReportStep(2)}>Continuar<ChevronRight size={17} /></button></div>}
            {reportStep === 2 && <div className="report-step"><div className="upload-location-grid"><label className={`photo-uploader ${photoPreview ? "has-photo" : ""}`} style={photoPreview ? { backgroundImage: `linear-gradient(rgba(7,29,34,.15), rgba(7,29,34,.5)), url(${photoPreview})` } : undefined}><input type="file" accept="image/*" onChange={handlePhoto} /><span className="upload-icon">{photoPreview ? <Camera size={22} /> : <Upload size={22} />}</span><strong>{photoPreview ? "Foto adicionada" : "Adicionar uma foto"}</strong><small>{photoPreview ? "Toque para substituir" : "Ajuda a equipe a validar o risco"}</small></label><button type="button" className={`location-confirm ${locationConfirmed ? "confirmed" : ""} ${locationError ? "unavailable" : ""}`} onClick={confirmLocation}><span>{locationError ? <MapPin size={22} /> : <LocateFixed size={22} />}</span><strong>{locationConfirmed ? "Localização confirmada" : locationError ? "Usando referência manual" : "Usar minha localização"}</strong><small>{locationConfirmed || locationError ? selectedRegion.name : "Você poderá revisar antes de enviar"}</small>{locationConfirmed && <i><Check size={14} /></i>}</button></div><label className="field-label"><span>Gravidade percebida</span><select value={reportSeverity} onChange={(event) => setReportSeverity(event.target.value as CommunityReport["severity"])}><option>Moderada</option><option>Alta</option><option>Crítica</option></select></label><label className="field-label"><span>Conte brevemente o que está acontecendo <em>opcional</em></span><textarea value={reportDescription} onChange={(event) => setReportDescription(event.target.value)} placeholder="Ex.: água acumulada perto de casas e com mau cheiro..." maxLength={240} /><small>{reportDescription.length}/240</small></label><button type="button" className="button button-primary button-full" onClick={() => setReportStep(3)}>Revisar reporte<ChevronRight size={17} /></button></div>}
            {reportStep === 3 && <div className="report-step"><div className="report-summary"><div className="summary-map"><div className="summary-pin"><MapPin size={18} /></div><div className="summary-ring" /><span>{selectedRegion.name}</span></div><div className="summary-details"><span className="summary-icon"><Droplets size={20} /></span><span><small>Categoria</small><strong>{reportCategory}</strong><em>{reportSeverity} · próximo à sua localização</em></span></div>{reportDescription && <p className="summary-description">“{reportDescription}”</p>}<div className="privacy-note"><ShieldCheck size={18} /><span><strong>Seu reporte pode ser anônimo</strong><small>Nenhum dado pessoal será exibido publicamente.</small></span></div></div><div className="instant-guidance"><Info size={18} /><span><strong>Enquanto isso</strong><small>{reportCategory === "Água parada" ? "Não toque no material. Se for seguro, mantenha crianças e animais afastados." : reportCategory === "Alagamento" ? "Não atravesse a área e procure uma rota mais alta e segura." : "Evite contato direto e mantenha distância do ponto reportado."}</small></span></div><button type="button" className="button button-primary button-full submit-report" onClick={submitReport}>Enviar reporte<Send size={17} /></button><p className="submission-note">Ao enviar, você receberá um protocolo para acompanhar a resposta.</p></div>}
          </section>
        </div>
      )}

      {toast && <div className="toast" role="status"><span><CheckCircle2 size={19} /></span><p>{toast}</p><button type="button" onClick={() => setToast("")} aria-label="Fechar aviso"><X size={15} /></button></div>}
    </div>
  );
}
