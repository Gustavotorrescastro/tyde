"use client";

import {
  Activity,
  Ambulance,
  ArrowUpRight,
  BellRing,
  Building2,
  Check,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  Copy,
  Database,
  Flame,
  HeartPulse,
  Hospital,
  Info,
  Layers3,
  MapPin,
  Radar,
  Radio,
  Search,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Stethoscope,
} from "lucide-react";
import { CSSProperties, useEffect, useMemo, useState } from "react";
import PernambucoGeometry from "./pernambuco-municipios.json";

type Priority = "critical" | "moderate" | "light";
type DiseaseId = "all" | "dengue" | "chikungunya" | "leptospirose" | "srag";
type MapMode = "priority" | "diseases" | "support";

type DiseaseSignal = {
  id: Exclude<DiseaseId, "all">;
  name: string;
  cases: number;
  trend: number;
};

type SupportUnit = {
  name: string;
  type: string;
  status: "Operacional" | "Atenção";
};

type Region = {
  id: string;
  ibgeCode: string;
  name: string;
  geres: string;
  macroregion: string;
  priority: Priority;
  score: number;
  population: string;
  updated: string;
  longitude: number;
  latitude: number;
  summary: string;
  diseases: DiseaseSignal[];
  guidance: string[];
  support: SupportUnit[];
};

type GeoFeature = {
  type: "Feature";
  geometry: {
    type: "Polygon" | "MultiPolygon";
    coordinates: number[][][] | number[][][][];
  };
  properties: { codarea: string };
};

type GeoData = {
  type: "FeatureCollection";
  features: GeoFeature[];
};

const priorityMeta: Record<Priority, { label: string; short: string; copy: string }> = {
  critical: { label: "Crítica", short: "C", copy: "Resposta imediata" },
  moderate: { label: "Moderada", short: "M", copy: "Ação coordenada" },
  light: { label: "Leve", short: "L", copy: "Monitoramento ativo" },
};

const diseaseOptions: { id: DiseaseId; label: string }[] = [
  { id: "all", label: "Todas" },
  { id: "dengue", label: "Dengue" },
  { id: "chikungunya", label: "Chikungunya" },
  { id: "leptospirose", label: "Leptospirose" },
  { id: "srag", label: "SRAG" },
];

const regions: Region[] = [
  {
    id: "recife",
    ibgeCode: "2611606",
    name: "Recife",
    geres: "I GERES",
    macroregion: "Região Metropolitana",
    priority: "critical",
    score: 92,
    population: "1,49 mi",
    updated: "há 4 min",
    longitude: -34.8811,
    latitude: -8.0476,
    summary: "Pressão simultânea de arboviroses e ocorrências pós-chuva em áreas de alta densidade.",
    diseases: [
      { id: "dengue", name: "Dengue", cases: 438, trend: 18 },
      { id: "srag", name: "SRAG", cases: 124, trend: -4 },
      { id: "leptospirose", name: "Leptospirose", cases: 61, trend: 9 },
    ],
    guidance: [
      "Mobilizar vigilância de campo para os setores com maior concentração de sinais.",
      "Reforçar triagem de síndrome febril e notificação prioritária na rede sentinela.",
      "Validar a rota de referência hospitalar antes do despacho das equipes móveis.",
    ],
    support: [
      { name: "Hospital da Restauração", type: "Trauma e emergência 24h", status: "Operacional" },
      { name: "Hospital Correia Picanço", type: "Referência infectológica", status: "Atenção" },
    ],
  },
  {
    id: "petrolina",
    ibgeCode: "2611101",
    name: "Petrolina",
    geres: "VIII GERES",
    macroregion: "Sertão do São Francisco",
    priority: "critical",
    score: 88,
    population: "386 mil",
    updated: "há 7 min",
    longitude: -40.5008,
    latitude: -9.3891,
    summary: "Expansão de sinais de dengue e chikungunya com pressão crescente sobre a rede regional.",
    diseases: [
      { id: "dengue", name: "Dengue", cases: 294, trend: 21 },
      { id: "chikungunya", name: "Chikungunya", cases: 73, trend: 14 },
      { id: "srag", name: "SRAG", cases: 47, trend: 3 },
    ],
    guidance: [
      "Priorizar bloqueio vetorial nos setores com transmissão sustentada.",
      "Alinhar o transporte sanitário com a regulação interestadual do Vale do São Francisco.",
      "Reservar capacidade de observação clínica para pacientes com sinais de alarme.",
    ],
    support: [
      { name: "Hospital Universitário", type: "Alta complexidade regional", status: "Atenção" },
      { name: "Hospital Dom Malan", type: "Materno-infantil", status: "Operacional" },
    ],
  },
  {
    id: "caruaru",
    ibgeCode: "2604106",
    name: "Caruaru",
    geres: "IV GERES",
    macroregion: "Agreste Central",
    priority: "critical",
    score: 84,
    population: "402 mil",
    updated: "há 5 min",
    longitude: -35.9699,
    latitude: -8.2846,
    summary: "Aumento de dengue associado a maior procura por atendimento respiratório na rede regional.",
    diseases: [
      { id: "dengue", name: "Dengue", cases: 212, trend: 16 },
      { id: "srag", name: "SRAG", cases: 96, trend: 11 },
      { id: "chikungunya", name: "Chikungunya", cases: 34, trend: 5 },
    ],
    guidance: [
      "Abrir sala de situação regional e confirmar disponibilidade das equipes municipais.",
      "Separar os fluxos respiratório e de síndrome febril nas unidades de maior demanda.",
      "Antecipar reposição de testes, hidratação e insumos de proteção individual.",
    ],
    support: [
      { name: "Hospital Mestre Vitalino", type: "Emergência e referência regional", status: "Operacional" },
      { name: "Hospital Regional do Agreste", type: "Urgência e trauma", status: "Atenção" },
    ],
  },
  {
    id: "palmares",
    ibgeCode: "2610004",
    name: "Palmares",
    geres: "III GERES",
    macroregion: "Mata Sul",
    priority: "moderate",
    score: 72,
    population: "64 mil",
    updated: "há 8 min",
    longitude: -35.5914,
    latitude: -8.6842,
    summary: "Ocorrências hídricas elevam a atenção para leptospirose e ampliam focos de arboviroses.",
    diseases: [
      { id: "dengue", name: "Dengue", cases: 104, trend: 8 },
      { id: "leptospirose", name: "Leptospirose", cases: 39, trend: 22 },
      { id: "chikungunya", name: "Chikungunya", cases: 21, trend: 2 },
    ],
    guidance: [
      "Mapear áreas com contato recente com água de inundação e acionar busca ativa.",
      "Orientar unidades para identificação precoce de sinais compatíveis com leptospirose.",
      "Posicionar kits de proteção e hidratação junto às equipes de resposta municipal.",
    ],
    support: [
      { name: "Hospital Regional dos Palmares", type: "Referência da Mata Sul", status: "Operacional" },
      { name: "UPA Palmares", type: "Pronto atendimento", status: "Operacional" },
    ],
  },
  {
    id: "goiana",
    ibgeCode: "2606200",
    name: "Goiana",
    geres: "XII GERES",
    macroregion: "Mata Norte",
    priority: "moderate",
    score: 67,
    population: "85 mil",
    updated: "há 11 min",
    longitude: -35.0025,
    latitude: -7.5606,
    summary: "Transmissão localizada de dengue e chikungunya demanda resposta vetorial coordenada.",
    diseases: [
      { id: "dengue", name: "Dengue", cases: 127, trend: 12 },
      { id: "chikungunya", name: "Chikungunya", cases: 42, trend: 17 },
      { id: "srag", name: "SRAG", cases: 19, trend: -2 },
    ],
    guidance: [
      "Concentrar visitas e bloqueio vetorial no raio dos sinais mais recentes.",
      "Compartilhar a lista de áreas prioritárias com agentes comunitários e endemias.",
      "Manter a unidade regional informada sobre evolução de casos com sinais de alarme.",
    ],
    support: [
      { name: "Hospital Belarmino Correia", type: "Referência regional", status: "Operacional" },
      { name: "UPA Goiana", type: "Pronto atendimento", status: "Operacional" },
    ],
  },
  {
    id: "serra-talhada",
    ibgeCode: "2613909",
    name: "Serra Talhada",
    geres: "XI GERES",
    macroregion: "Sertão do Pajeú",
    priority: "moderate",
    score: 61,
    population: "98 mil",
    updated: "há 9 min",
    longitude: -38.2968,
    latitude: -7.9819,
    summary: "Sinais de arbovirose permanecem concentrados e sob acompanhamento regional.",
    diseases: [
      { id: "dengue", name: "Dengue", cases: 86, trend: 7 },
      { id: "chikungunya", name: "Chikungunya", cases: 18, trend: 4 },
      { id: "srag", name: "SRAG", cases: 24, trend: -5 },
    ],
    guidance: [
      "Manter a investigação territorial nos municípios conectados pelo mesmo corredor assistencial.",
      "Revisar semanalmente os estoques de hidratação e testes rápidos da regional.",
      "Acionar apoio estadual caso a ocupação de observação ultrapasse o limiar operacional.",
    ],
    support: [
      { name: "Hospital Geral do Sertão", type: "Emergência regional", status: "Operacional" },
      { name: "Hospam", type: "Referência assistencial", status: "Operacional" },
    ],
  },
  {
    id: "arcoverde",
    ibgeCode: "2601201",
    name: "Arcoverde",
    geres: "VI GERES",
    macroregion: "Sertão do Moxotó",
    priority: "moderate",
    score: 58,
    population: "82 mil",
    updated: "há 13 min",
    longitude: -37.0531,
    latitude: -8.4187,
    summary: "Dengue em patamar de atenção, com sinais hídricos isolados em investigação.",
    diseases: [
      { id: "dengue", name: "Dengue", cases: 61, trend: 6 },
      { id: "srag", name: "SRAG", cases: 29, trend: 1 },
      { id: "leptospirose", name: "Leptospirose", cases: 9, trend: 3 },
    ],
    guidance: [
      "Validar os focos prioritários antes de ampliar o perímetro de intervenção.",
      "Manter comunicação diária entre vigilância epidemiológica e atenção primária.",
      "Preservar equipes de reserva para deslocamentos no eixo da BR-232.",
    ],
    support: [
      { name: "Hospital Regional Ruy de Barros", type: "Referência regional", status: "Operacional" },
      { name: "UPA Arcoverde", type: "Pronto atendimento", status: "Operacional" },
    ],
  },
  {
    id: "garanhuns",
    ibgeCode: "2606002",
    name: "Garanhuns",
    geres: "V GERES",
    macroregion: "Agreste Meridional",
    priority: "light",
    score: 34,
    population: "151 mil",
    updated: "há 16 min",
    longitude: -36.4966,
    latitude: -8.8907,
    summary: "Indicadores estáveis, com vigilância respiratória mantida por precaução sazonal.",
    diseases: [
      { id: "srag", name: "SRAG", cases: 38, trend: -7 },
      { id: "dengue", name: "Dengue", cases: 22, trend: -3 },
      { id: "chikungunya", name: "Chikungunya", cases: 7, trend: 0 },
    ],
    guidance: [
      "Manter monitoramento de rotina e revisar o painel na próxima janela de atualização.",
      "Preservar triagem respiratória e comunicação com unidades sentinela.",
      "Sem necessidade de expansão de equipes neste momento.",
    ],
    support: [
      { name: "Hospital Regional Dom Moura", type: "Referência regional", status: "Operacional" },
      { name: "UPA Garanhuns", type: "Pronto atendimento", status: "Operacional" },
    ],
  },
  {
    id: "salgueiro",
    ibgeCode: "2612208",
    name: "Salgueiro",
    geres: "VII GERES",
    macroregion: "Sertão Central",
    priority: "light",
    score: 28,
    population: "62 mil",
    updated: "há 18 min",
    longitude: -39.1191,
    latitude: -8.0737,
    summary: "Baixa pressão assistencial e redução dos principais sinais epidemiológicos.",
    diseases: [
      { id: "srag", name: "SRAG", cases: 31, trend: -9 },
      { id: "dengue", name: "Dengue", cases: 18, trend: -5 },
      { id: "leptospirose", name: "Leptospirose", cases: 4, trend: 0 },
    ],
    guidance: [
      "Manter a rotina de notificação e a prontidão mínima da regional.",
      "Verificar semanalmente corredores de deslocamento e disponibilidade de transporte.",
      "Reavaliar somente diante de mudança sustentada dos indicadores.",
    ],
    support: [
      { name: "Hospital Regional Inácio de Sá", type: "Referência regional", status: "Operacional" },
      { name: "UPA Salgueiro", type: "Pronto atendimento", status: "Operacional" },
    ],
  },
  {
    id: "fernando-noronha",
    ibgeCode: "2605459",
    name: "Fernando de Noronha",
    geres: "I GERES",
    macroregion: "Distrito Estadual",
    priority: "light",
    score: 22,
    population: "3,2 mil",
    updated: "há 21 min",
    longitude: -32.4233,
    latitude: -3.8547,
    summary: "Cenário estável, com vigilância reforçada pela particularidade logística insular.",
    diseases: [
      { id: "dengue", name: "Dengue", cases: 6, trend: -2 },
      { id: "srag", name: "SRAG", cases: 3, trend: 0 },
      { id: "chikungunya", name: "Chikungunya", cases: 1, trend: 0 },
    ],
    guidance: [
      "Manter vigilância de entrada e estoque mínimo para resposta sem apoio imediato do continente.",
      "Confirmar janela logística para eventual remoção aeromédica.",
      "Sem necessidade de reforço externo no cenário atual.",
    ],
    support: [
      { name: "Hospital São Lucas", type: "Atendimento insular", status: "Operacional" },
      { name: "SAMU Noronha", type: "Resposta pré-hospitalar", status: "Operacional" },
    ],
  },
];

const emergencyContacts = [
  { id: "samu", label: "SAMU", number: "192", detail: "Urgência médica", href: "tel:192", icon: Ambulance },
  { id: "bombeiros", label: "Bombeiros", number: "193", detail: "Resgate e salvamento", href: "tel:193", icon: Flame },
  { id: "defesa", label: "Defesa Civil", number: "199", detail: "Desastres e risco", href: "tel:199", icon: ShieldAlert },
  { id: "cievs", label: "CIEVS PE", number: "24h", detail: "Evento de saúde pública", href: "tel:+5581994884267", icon: HeartPulse },
];

const mapModes: { id: MapMode; label: string; icon: typeof Radar }[] = [
  { id: "priority", label: "Prioridade", icon: Radar },
  { id: "diseases", label: "Doenças", icon: Activity },
  { id: "support", label: "Suporte", icon: Hospital },
];

const geographicData = PernambucoGeometry as GeoData;
const mainlandBounds = { minLon: -41.42, maxLon: -34.78, minLat: -9.53, maxLat: -7.1 };
const islandBounds = { minLon: -32.49, maxLon: -32.36, minLat: -3.92, maxLat: -3.82 };

function projectPoint(longitude: number, latitude: number, isIsland = false) {
  if (isIsland) {
    const x = 866 + ((longitude - islandBounds.minLon) / (islandBounds.maxLon - islandBounds.minLon)) * 82;
    const y = 46 + ((islandBounds.maxLat - latitude) / (islandBounds.maxLat - islandBounds.minLat)) * 48;
    return { x, y };
  }

  const x = 31 + ((longitude - mainlandBounds.minLon) / (mainlandBounds.maxLon - mainlandBounds.minLon)) * 946;
  const y = 57 + ((mainlandBounds.maxLat - latitude) / (mainlandBounds.maxLat - mainlandBounds.minLat)) * 326;
  return { x, y };
}

function featurePath(feature: GeoFeature) {
  const isIsland = feature.properties.codarea === "2605459";
  const polygons = feature.geometry.type === "Polygon"
    ? [feature.geometry.coordinates as number[][][]]
    : feature.geometry.coordinates as number[][][][];

  return polygons
    .flatMap((polygon) => polygon.map((ring) => ring.map(([longitude, latitude], index) => {
      const point = projectPoint(longitude, latitude, isIsland);
      return `${index === 0 ? "M" : "L"}${point.x.toFixed(2)},${point.y.toFixed(2)}`;
    }).join(" ") + " Z"))
    .join(" ");
}

function markerPosition(region: Region) {
  if (region.id === "fernando-noronha") return { x: 88.6, y: 14.6 };
  const point = projectPoint(region.longitude, region.latitude);
  return { x: (point.x / 1024) * 100, y: (point.y / 430) * 100 };
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("pt-BR").format(value);
}

function diseaseTotal(region: Region, disease: DiseaseId) {
  if (disease === "all") return region.diseases.reduce((total, item) => total + item.cases, 0);
  return region.diseases.find((item) => item.id === disease)?.cases ?? 0;
}

function PriorityBadge({ priority, compact = false }: { priority: Priority; compact?: boolean }) {
  return (
    <span className={`priority-badge priority-${priority} ${compact ? "is-compact" : ""}`}>
      <i aria-hidden="true" />
      {priorityMeta[priority].label}
    </span>
  );
}

function PernambucoMap({
  selected,
  onSelect,
  disease,
  mode,
}: {
  selected: Region;
  onSelect: (region: Region) => void;
  disease: DiseaseId;
  mode: MapMode;
}) {
  const paths = useMemo(() => geographicData.features.map((feature) => ({
    code: feature.properties.codarea,
    path: featurePath(feature),
  })), []);

  const visibleRegions = regions.filter((region) => disease === "all" || diseaseTotal(region, disease) > 0);

  return (
    <div className={`map-stage map-mode-${mode}`} data-testid="pernambuco-map">
      <div className="map-grid" aria-hidden="true" />
      <div className="map-scan" aria-hidden="true" />
      <svg className="territory-map" viewBox="0 0 1024 430" role="img" aria-labelledby="map-title map-description">
        <title id="map-title">Mapa territorial de Pernambuco</title>
        <desc id="map-description">Malha geográfica municipal com marcadores operacionais de prioridade e doenças.</desc>
        <g className="municipality-layer" fillRule="evenodd">
          {paths.map(({ code, path }) => (
            <path
              key={code}
              d={path}
              className={code === selected.ibgeCode ? `municipality is-selected priority-${selected.priority}` : "municipality"}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </g>
      </svg>

      <div className="island-label" aria-hidden="true">
        <span>FN</span>
        <small>Distrito insular</small>
      </div>

      <div className="map-connector" style={{
        "--marker-x": `${markerPosition(selected).x}%`,
        "--marker-y": `${markerPosition(selected).y}%`,
      } as CSSProperties} aria-hidden="true" />

      {visibleRegions.map((region) => {
        const position = markerPosition(region);
        const metric = mode === "priority"
          ? region.score
          : mode === "support"
            ? region.support.length
            : diseaseTotal(region, disease);
        const metricLabel = mode === "priority" ? "índice" : mode === "support" ? "pontos de suporte" : "sinais";
        const Icon = mode === "support" ? Hospital : mode === "diseases" ? Activity : MapPin;

        return (
          <button
            key={region.id}
            type="button"
            className={`territory-marker marker-${region.priority} ${selected.id === region.id ? "is-selected" : ""}`}
            style={{ "--marker-x": `${position.x}%`, "--marker-y": `${position.y}%` } as CSSProperties}
            onClick={() => onSelect(region)}
            aria-label={`${region.name}, prioridade ${priorityMeta[region.priority].label}, ${metric} ${metricLabel}`}
          >
            <span className="marker-halo" aria-hidden="true" />
            <span className="marker-core">
              {mode === "priority" ? <strong>{metric}</strong> : <Icon size={14} aria-hidden="true" />}
            </span>
            <span className="marker-caption">{region.name}</span>
            <span className="marker-tooltip" role="tooltip">
              <b>{region.name}</b>
              <small>{metric} {metricLabel} · {priorityMeta[region.priority].label}</small>
            </span>
          </button>
        );
      })}

      <div className="map-scale" aria-hidden="true"><span />100 km</div>
      <div className="map-coordinate" aria-hidden="true">8.8137° S · 36.9541° O</div>
    </div>
  );
}

export default function TydeCommandCenter() {
  const [selectedId, setSelectedId] = useState("recife");
  const [diseaseFilter, setDiseaseFilter] = useState<DiseaseId>("all");
  const [mapMode, setMapMode] = useState<MapMode>("priority");
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState("");
  const [dispatchedId, setDispatchedId] = useState<string | null>(null);

  const selected = regions.find((region) => region.id === selectedId) ?? regions[0];
  const priorityCounts = useMemo(() => ({
    critical: regions.filter((region) => region.priority === "critical").length,
    moderate: regions.filter((region) => region.priority === "moderate").length,
    light: regions.filter((region) => region.priority === "light").length,
  }), []);

  const queue = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("pt-BR");
    return regions.filter((region) => {
      const matchesQuery = !normalized || `${region.name} ${region.macroregion}`.toLocaleLowerCase("pt-BR").includes(normalized);
      const matchesDisease = diseaseFilter === "all" || diseaseTotal(region, diseaseFilter) > 0;
      return matchesQuery && matchesDisease;
    });
  }, [diseaseFilter, query]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function selectRegion(region: Region) {
    setSelectedId(region.id);
  }

  function selectDisease(disease: DiseaseId) {
    setDiseaseFilter(disease);
    setMapMode(disease === "all" ? "priority" : "diseases");
  }

  async function copyBrief() {
    const text = `${selected.name} · ${priorityMeta[selected.priority].label} · índice ${selected.score}. ${selected.summary}`;
    try {
      await navigator.clipboard.writeText(text);
      setToast("Resumo territorial copiado.");
    } catch {
      setToast("Não foi possível copiar neste navegador.");
    }
  }

  function dispatchGuidance() {
    setDispatchedId(selected.id);
    setToast(`Orientação de ${selected.name} enviada à coordenação.`);
  }

  return (
    <main className="command-app">
      <header className="command-header">
        <div className="brand-lockup" aria-label="Tyde Comando Epidemiológico">
          <span className="brand-symbol" aria-hidden="true"><Activity size={20} /></span>
          <span>
            <strong>TYDE</strong>
            <small>Comando epidemiológico</small>
          </span>
        </div>

        <div className="header-context">
          <span className="context-icon" aria-hidden="true"><MapPin size={16} /></span>
          <span>
            <small>Centro integrado</small>
            <strong>Pernambuco em vigilância</strong>
          </span>
        </div>

        <div className="header-actions">
          <span className="simulation-badge"><i aria-hidden="true" /> Cenário demonstrativo</span>
          <button className="header-icon-button" type="button" aria-label="Ver dois alertas operacionais" onClick={() => setToast("2 alertas aguardam validação regional.")}>
            <BellRing size={18} />
            <b>2</b>
          </button>
          <button className="operator-button" type="button" aria-label="Perfil da central integrada">CI</button>
        </div>
      </header>

      <div className="status-ribbon" role="status">
        <span><Radio size={13} aria-hidden="true" /> Operação ativa</span>
        <span><Database size={13} aria-hidden="true" /> 185 recortes territoriais</span>
        <span><Clock3 size={13} aria-hidden="true" /> Atualização simulada: agora</span>
        <span className="ribbon-source">Base geográfica oficial do IBGE · indicadores de treinamento</span>
      </div>

      <div className="command-workspace">
        <aside className="left-rail" aria-label="Priorização territorial">
          <section className="rail-section state-summary">
            <div className="section-title-row">
              <div>
                <span className="section-kicker">Panorama estadual</span>
                <h1>Prioridade territorial</h1>
              </div>
              <span className="live-indicator"><i /> ao vivo</span>
            </div>
            <div className="priority-summary" aria-label="Resumo das prioridades">
              <div className="summary-critical"><strong>{String(priorityCounts.critical).padStart(2, "0")}</strong><span>Críticas</span></div>
              <div className="summary-moderate"><strong>{String(priorityCounts.moderate).padStart(2, "0")}</strong><span>Moderadas</span></div>
              <div className="summary-light"><strong>{String(priorityCounts.light).padStart(2, "0")}</strong><span>Leves</span></div>
            </div>
          </section>

          <section className="rail-section disease-filter-section">
            <div className="section-label"><Activity size={14} /> Doenças monitoradas</div>
            <div className="disease-filters" role="group" aria-label="Filtrar marcadores por doença">
              {diseaseOptions.map((disease) => (
                <button
                  key={disease.id}
                  type="button"
                  className={diseaseFilter === disease.id ? "active" : ""}
                  onClick={() => selectDisease(disease.id)}
                  aria-pressed={diseaseFilter === disease.id}
                >
                  {disease.label}
                </button>
              ))}
            </div>
          </section>

          <section className="rail-section territory-queue-section">
            <div className="queue-heading">
              <span className="section-label"><Radar size={14} /> Fila territorial</span>
              <small>{queue.length} regiões</small>
            </div>
            <label className="region-search">
              <Search size={14} aria-hidden="true" />
              <span className="sr-only">Buscar região</span>
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar município ou região" />
            </label>
            <div className="territory-queue">
              {queue.map((region, index) => (
                <button
                  key={region.id}
                  type="button"
                  className={selected.id === region.id ? "active" : ""}
                  onClick={() => selectRegion(region)}
                >
                  <span className={`queue-rank rank-${region.priority}`}>{String(index + 1).padStart(2, "0")}</span>
                  <span className="queue-copy">
                    <strong>{region.name}</strong>
                    <small>{region.geres} · {diseaseTotal(region, diseaseFilter)} sinais</small>
                  </span>
                  <span className={`queue-score score-${region.priority}`}>{region.score}</span>
                  <ChevronRight size={14} aria-hidden="true" />
                </button>
              ))}
              {queue.length === 0 && <p className="empty-state">Nenhuma região encontrada.</p>}
            </div>
          </section>

          <section className="rail-section emergency-hub" aria-labelledby="emergency-title">
            <div className="hub-heading">
              <span className="hub-icon"><Siren size={15} /></span>
              <div><span className="section-kicker">Hub informacional</span><h2 id="emergency-title">Canais de resposta</h2></div>
            </div>
            <div className="contact-grid">
              {emergencyContacts.map((contact) => {
                const Icon = contact.icon;
                return (
                  <a key={contact.id} href={contact.href} aria-label={`Ligar para ${contact.label}: ${contact.number}`}>
                    <Icon size={15} aria-hidden="true" />
                    <span><strong>{contact.label}</strong><small>{contact.detail}</small></span>
                    <b>{contact.number}</b>
                  </a>
                );
              })}
            </div>
          </section>
        </aside>

        <section className="map-panel" aria-labelledby="territory-map-heading">
          <div className="map-panel-header">
            <div>
              <span className="section-kicker">Consciência situacional</span>
              <h2 id="territory-map-heading">Território de Pernambuco</h2>
              <p>Prioridades epidemiológicas e rede de resposta em uma única visão operacional.</p>
            </div>
            <div className="map-mode-control" role="group" aria-label="Camada do mapa">
              <Layers3 size={15} aria-hidden="true" />
              {mapModes.map((item) => {
                const Icon = item.icon;
                return (
                  <button key={item.id} type="button" className={mapMode === item.id ? "active" : ""} onClick={() => setMapMode(item.id)} aria-pressed={mapMode === item.id}>
                    <Icon size={13} aria-hidden="true" /> {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <PernambucoMap selected={selected} onSelect={selectRegion} disease={diseaseFilter} mode={mapMode} />

          <footer className="map-footer">
            <div className="map-legend" aria-label="Legenda de prioridade">
              <span><i className="legend-critical" /> Crítica</span>
              <span><i className="legend-moderate" /> Moderada</span>
              <span><i className="legend-light" /> Leve</span>
            </div>
            <a href="https://www.ibge.gov.br/geociencias/organizacao-do-territorio/malhas-territoriais/15774-malhas.html" target="_blank" rel="noreferrer">
              Malha territorial IBGE <ArrowUpRight size={12} />
            </a>
          </footer>
        </section>

        <aside className="right-rail" aria-label="Inteligência da região selecionada">
          <div className="region-detail" key={selected.id}>
            <section className="region-overview">
              <div className="detail-topline">
                <span>{selected.geres} · {selected.updated}</span>
                <PriorityBadge priority={selected.priority} />
              </div>
              <div className="region-title-row">
                <div>
                  <span className="section-kicker">Região selecionada</span>
                  <h2>{selected.name}</h2>
                  <p>{selected.macroregion} · {selected.population} hab.</p>
                </div>
                <div className={`risk-gauge gauge-${selected.priority}`} aria-label={`Índice de prioridade ${selected.score} de 100`}>
                  <strong>{selected.score}</strong><small>/100</small>
                </div>
              </div>
              <p className="region-summary">{selected.summary}</p>
            </section>

            <section className="signal-section">
              <div className="section-label"><Stethoscope size={14} /> Sinais por doença</div>
              <div className="signal-list">
                {selected.diseases.map((disease) => (
                  <button key={disease.id} type="button" onClick={() => selectDisease(disease.id)} aria-label={`Filtrar mapa por ${disease.name}`}>
                    <span className={`disease-dot disease-${disease.id}`} />
                    <span><strong>{disease.name}</strong><small>Janela móvel de 14 dias</small></span>
                    <b>{formatNumber(disease.cases)}</b>
                    <em className={disease.trend > 0 ? "trend-up" : disease.trend < 0 ? "trend-down" : ""}>{disease.trend > 0 ? "+" : ""}{disease.trend}%</em>
                  </button>
                ))}
              </div>
            </section>

            <section className={`guidance-card guidance-${selected.priority}`}>
              <div className="guidance-heading">
                <span><ClipboardCheck size={16} /></span>
                <div><small>Orientação personalizada</small><h3>{priorityMeta[selected.priority].copy}</h3></div>
              </div>
              <ol>
                {selected.guidance.map((item, index) => (
                  <li key={item}><span>{String(index + 1).padStart(2, "0")}</span><p>{item}</p></li>
                ))}
              </ol>
              <div className="guidance-actions">
                <button type="button" className="primary-action" onClick={dispatchGuidance} disabled={dispatchedId === selected.id}>
                  {dispatchedId === selected.id ? <><Check size={15} /> Orientação enviada</> : <><Radio size={15} /> Despachar orientação</>}
                </button>
                <button type="button" className="icon-action" onClick={copyBrief} aria-label="Copiar resumo territorial" title="Copiar resumo"><Copy size={15} /></button>
              </div>
            </section>

            <section className="support-section">
              <div className="support-heading">
                <span className="section-label"><Building2 size={14} /> Rede de suporte</span>
                <span className="capacity-status"><i /> {selected.support.length} referências</span>
              </div>
              <div className="support-list">
                {selected.support.map((unit) => (
                  <div key={unit.name}>
                    <span className="support-icon"><Hospital size={15} /></span>
                    <span><strong>{unit.name}</strong><small>{unit.type}</small></span>
                    <em className={unit.status === "Atenção" ? "status-attention" : ""}>{unit.status}</em>
                  </div>
                ))}
              </div>
            </section>

            <p className="safety-note"><Info size={13} /> Os indicadores são simulados para demonstração. Em ocorrências reais, confirme a regulação e os canais oficiais.</p>
          </div>
        </aside>
      </div>

      {toast && <div className="toast" role="status"><ShieldCheck size={16} /> {toast}</div>}
    </main>
  );
}
