/**
 * Base local e deterministica do Tyde.
 * Santa Aurora e todos os bairros abaixo sao ficticios.
 */

export type ScenarioId = "stable" | "rain" | "postFlood";
export type Severity = "baixo" | "moderado" | "alto" | "critico";
export type Audience = "morador" | "acs" | "gestao" | "todos";
export type RiskFactorKey = "clima" | "territorio" | "saneamento" | "saude";

export interface ScenarioMetrics {
  rainfall24h: number;
  rainfall72h: number;
  soilSaturation: number;
  streamLevel: number;
  standingWater: number;
  diseasePressure: number;
  reports: number;
  trend: "caindo" | "estavel" | "subindo";
}

export interface Scenario {
  id: ScenarioId;
  label: string;
  shortLabel: string;
  description: string;
  moment: string;
  headline: string;
}

export interface Region {
  id: string;
  name: string;
  shortName: string;
  population: number;
  households: number;
  areaKm2: number;
  center: { lat: number; lng: number; x: number; y: number };
  mapPath: string;
  terrain: string;
  elevationMeters: number;
  sanitationCoverage: number;
  drainageCapacity: number;
  floodHistory: number;
  imperviousSurface: number;
  terrainExposure: number;
  epidemiologicalPressure: number;
  color: string;
  scenarioMetrics: Record<ScenarioId, ScenarioMetrics>;
}

export interface Report {
  id: string;
  regionId: string;
  category: "agua_parada" | "esgoto" | "entulho" | "alagamento";
  title: string;
  description: string;
  location: { lat: number; lng: number; label: string };
  imageUrl: string;
  createdAt: string;
  author: string;
  status: "recebido" | "validado" | "encaminhado" | "resolvido";
  confirmations: number;
}

export interface Alert {
  id: string;
  regionId: string;
  scenarioId: ScenarioId;
  type: "alagamento" | "contaminacao" | "arbovirose" | "calor";
  severity: Severity;
  title: string;
  message: string;
  issuedAt: string;
  validity: string;
  action: string;
}

export interface HealthResource {
  id: string;
  name: string;
  kind: "ubs" | "upa" | "abrigo" | "defesa_civil" | "apoio_comunitario";
  regionId: string;
  address: string;
  location: { lat: number; lng: number };
  hours: string;
  phone: string;
  status: "aberto" | "atencao" | "plantao";
  services: string[];
}

export interface Recommendation {
  id: string;
  title: string;
  description: string;
  audience: Audience;
  scenarios: ScenarioId[];
  minimumSeverity: Severity;
  category: "seguranca" | "saude" | "mobilizacao" | "gestao";
  timeframe: string;
  cta: string;
}

export interface RiskFactor {
  key: RiskFactorKey;
  label: string;
  value: number;
  weight: number;
  contribution: number;
  explanation: string;
}

export interface RiskResult {
  score: number;
  severity: Severity;
  factors: RiskFactor[];
  trend: ScenarioMetrics["trend"];
  summary: string;
}

export const scenarios: Scenario[] = [
  {
    id: "stable",
    label: "Tempo estavel",
    shortLabel: "Agora",
    description: "Pouca chuva e operacao preventiva de rotina.",
    moment: "10 jul, 08:00",
    headline: "Janela ideal para prevenir",
  },
  {
    id: "rain",
    label: "Chuva intensa",
    shortLabel: "+6 horas",
    description: "Chuva forte, solo saturando e canais em elevacao.",
    moment: "10 jul, 14:00",
    headline: "Risco territorial em aceleracao",
  },
  {
    id: "postFlood",
    label: "Pos-alagamento",
    shortLabel: "+36 horas",
    description: "A agua baixa, mas o risco sanitario continua alto.",
    moment: "11 jul, 20:00",
    headline: "Atencao para contaminacao e vetores",
  },
];

const m = (
  rainfall24h: number,
  rainfall72h: number,
  soilSaturation: number,
  streamLevel: number,
  standingWater: number,
  diseasePressure: number,
  reports: number,
  trend: ScenarioMetrics["trend"],
): ScenarioMetrics => ({
  rainfall24h,
  rainfall72h,
  soilSaturation,
  streamLevel,
  standingWater,
  diseasePressure,
  reports,
  trend,
});

export const regions: Region[] = [
  {
    id: "jardim-das-aguas", name: "Jardim das Aguas", shortName: "Jd. das Aguas",
    population: 18420, households: 5960, areaKm2: 3.2,
    center: { lat: -8.087, lng: -34.946, x: 195, y: 172 },
    mapPath: "M94 82 L320 65 L360 225 L235 292 L78 230 Z",
    terrain: "Varzea e canais", elevationMeters: 4, sanitationCoverage: 61,
    drainageCapacity: 35, floodHistory: 88, imperviousSurface: 74,
    terrainExposure: 92, epidemiologicalPressure: 58, color: "#49d6ae",
    scenarioMetrics: {
      stable: m(4, 12, 28, 22, 24, 50, 3, "estavel"),
      rain: m(98, 184, 93, 96, 91, 66, 14, "subindo"),
      postFlood: m(13, 201, 94, 84, 96, 86, 19, "subindo"),
    },
  },
  {
    id: "morro-do-sol", name: "Morro do Sol", shortName: "Morro do Sol",
    population: 22110, households: 6870, areaKm2: 2.7,
    center: { lat: -8.079, lng: -34.924, x: 448, y: 166 },
    mapPath: "M320 65 L574 105 L548 268 L360 225 Z",
    terrain: "Encosta adensada", elevationMeters: 54, sanitationCoverage: 42,
    drainageCapacity: 42, floodHistory: 54, imperviousSurface: 69,
    terrainExposure: 78, epidemiologicalPressure: 72, color: "#f5c65c",
    scenarioMetrics: {
      stable: m(3, 10, 24, 18, 28, 62, 5, "estavel"),
      rain: m(82, 151, 79, 62, 69, 78, 12, "subindo"),
      postFlood: m(9, 168, 82, 48, 84, 92, 17, "subindo"),
    },
  },
  {
    id: "vila-esperanca", name: "Vila Esperanca", shortName: "V. Esperanca",
    population: 15780, households: 4980, areaKm2: 2.4,
    center: { lat: -8.106, lng: -34.951, x: 171, y: 377 },
    mapPath: "M78 230 L235 292 L315 458 L120 505 L55 365 Z",
    terrain: "Baixada urbanizada", elevationMeters: 8, sanitationCoverage: 74,
    drainageCapacity: 55, floodHistory: 70, imperviousSurface: 81,
    terrainExposure: 68, epidemiologicalPressure: 44, color: "#6cc9ff",
    scenarioMetrics: {
      stable: m(2, 9, 22, 20, 18, 38, 2, "caindo"),
      rain: m(91, 169, 87, 84, 73, 54, 10, "subindo"),
      postFlood: m(11, 182, 89, 71, 82, 72, 13, "subindo"),
    },
  },
  {
    id: "parque-das-mangueiras", name: "Parque das Mangueiras", shortName: "Mangueiras",
    population: 12650, households: 4210, areaKm2: 4.1,
    center: { lat: -8.102, lng: -34.929, x: 403, y: 346 },
    mapPath: "M235 292 L360 225 L548 268 L500 430 L315 458 Z",
    terrain: "Planalto arborizado", elevationMeters: 31, sanitationCoverage: 88,
    drainageCapacity: 72, floodHistory: 35, imperviousSurface: 44,
    terrainExposure: 30, epidemiologicalPressure: 30, color: "#8fe388",
    scenarioMetrics: {
      stable: m(1, 7, 18, 13, 12, 26, 1, "caindo"),
      rain: m(68, 118, 64, 42, 39, 35, 4, "subindo"),
      postFlood: m(6, 132, 67, 31, 43, 48, 5, "estavel"),
    },
  },
  {
    id: "nova-aurora", name: "Nova Aurora", shortName: "Nova Aurora",
    population: 20140, households: 6510, areaKm2: 5.3,
    center: { lat: -8.082, lng: -34.902, x: 647, y: 218 },
    mapPath: "M574 105 L734 172 L744 360 L548 268 Z",
    terrain: "Terraco urbano", elevationMeters: 38, sanitationCoverage: 92,
    drainageCapacity: 78, floodHistory: 22, imperviousSurface: 63,
    terrainExposure: 25, epidemiologicalPressure: 24, color: "#bda3ff",
    scenarioMetrics: {
      stable: m(1, 5, 14, 11, 8, 20, 1, "caindo"),
      rain: m(53, 96, 51, 33, 28, 28, 3, "subindo"),
      postFlood: m(4, 105, 54, 25, 32, 39, 4, "estavel"),
    },
  },
  {
    id: "porto-verde", name: "Porto Verde", shortName: "Porto Verde",
    population: 16930, households: 5380, areaKm2: 3.6,
    center: { lat: -8.108, lng: -34.907, x: 620, y: 414 },
    mapPath: "M548 268 L744 360 L690 535 L500 430 Z",
    terrain: "Margem de rio", elevationMeters: 3, sanitationCoverage: 48,
    drainageCapacity: 30, floodHistory: 94, imperviousSurface: 68,
    terrainExposure: 96, epidemiologicalPressure: 68, color: "#ff8d72",
    scenarioMetrics: {
      stable: m(5, 15, 34, 31, 35, 59, 6, "estavel"),
      rain: m(103, 197, 97, 99, 96, 79, 18, "subindo"),
      postFlood: m(16, 218, 98, 91, 99, 96, 24, "subindo"),
    },
  },
];

export const baseReports: Report[] = [
  { id: "rep-101", regionId: "porto-verde", category: "esgoto", title: "Esgoto transbordando", description: "Agua escura avancando pela calcada perto da escola.", location: { lat: -8.109, lng: -34.909, label: "Travessa do Cais" }, imageUrl: "/images/reportes/esgoto.webp", createdAt: "2026-07-10T07:42:00-03:00", author: "Moradora verificada", status: "encaminhado", confirmations: 14 },
  { id: "rep-102", regionId: "jardim-das-aguas", category: "agua_parada", title: "Agua parada em terreno", description: "Acumulo persistente ao lado do campo comunitario.", location: { lat: -8.088, lng: -34.945, label: "Rua das Acacias" }, imageUrl: "/images/reportes/agua-parada.webp", createdAt: "2026-07-10T07:18:00-03:00", author: "ACS Marcia", status: "validado", confirmations: 9 },
  { id: "rep-103", regionId: "morro-do-sol", category: "entulho", title: "Entulho bloqueando canaleta", description: "Folhas e residuos impedem o escoamento da chuva.", location: { lat: -8.080, lng: -34.925, label: "Ladeira do Horizonte" }, imageUrl: "/images/reportes/entulho.webp", createdAt: "2026-07-10T06:54:00-03:00", author: "Agente comunitario", status: "recebido", confirmations: 6 },
  { id: "rep-104", regionId: "vila-esperanca", category: "alagamento", title: "Rua com passagem reduzida", description: "Nivel da agua ja cobre parte do meio-fio.", location: { lat: -8.105, lng: -34.950, label: "Avenida da Uniao" }, imageUrl: "/images/reportes/alagamento.webp", createdAt: "2026-07-10T08:03:00-03:00", author: "Comerciante local", status: "validado", confirmations: 18 },
  { id: "rep-105", regionId: "parque-das-mangueiras", category: "agua_parada", title: "Recipientes no parque", description: "Pneus com agua depois da ultima chuva.", location: { lat: -8.101, lng: -34.930, label: "Praca das Mangueiras" }, imageUrl: "/images/reportes/agua-parada.webp", createdAt: "2026-07-09T17:31:00-03:00", author: "Coletivo do bairro", status: "resolvido", confirmations: 4 },
  { id: "rep-106", regionId: "nova-aurora", category: "entulho", title: "Descarte irregular", description: "Pequeno volume de material proximo a boca de lobo.", location: { lat: -8.083, lng: -34.903, label: "Alameda Central" }, imageUrl: "/images/reportes/entulho.webp", createdAt: "2026-07-09T16:22:00-03:00", author: "Morador anonimo", status: "encaminhado", confirmations: 3 },
];

export const alerts: Alert[] = [
  { id: "alt-01", regionId: "porto-verde", scenarioId: "rain", type: "alagamento", severity: "critico", title: "Evite a margem do rio", message: "O nivel pode atingir vias baixas nas proximas 2 horas.", issuedAt: "10 jul, 13:20", validity: "Ate 18:00", action: "Use a rota elevada pela Av. Aurora." },
  { id: "alt-02", regionId: "jardim-das-aguas", scenarioId: "rain", type: "alagamento", severity: "critico", title: "Canais perto do limite", message: "Chuva acumulada e solo saturado elevam o risco rapidamente.", issuedAt: "10 jul, 13:32", validity: "Ate 19:00", action: "Nao atravesse ruas com correnteza." },
  { id: "alt-03", regionId: "morro-do-sol", scenarioId: "rain", type: "alagamento", severity: "alto", title: "Atencao nas encostas", message: "Canaletas obstruidas aumentam o escoamento superficial.", issuedAt: "10 jul, 13:40", validity: "Ate 18:30", action: "Observe rachaduras e acione 199 se necessario." },
  { id: "alt-04", regionId: "porto-verde", scenarioId: "postFlood", type: "contaminacao", severity: "critico", title: "Risco de agua contaminada", message: "Reportes de esgoto coincidem com areas que permaneceram alagadas.", issuedAt: "11 jul, 08:10", validity: "Proximas 48h", action: "Evite contato e procure a UBS se tiver sintomas." },
  { id: "alt-05", regionId: "jardim-das-aguas", scenarioId: "postFlood", type: "arbovirose", severity: "alto", title: "Elimine focos hoje", message: "Agua residual amplia o risco de proliferacao de mosquitos.", issuedAt: "11 jul, 09:00", validity: "Proximos 7 dias", action: "Esvazie recipientes e envie um reporte com foto." },
];

export const healthResources: HealthResource[] = [
  { id: "res-01", name: "UBS Jardim das Aguas", kind: "ubs", regionId: "jardim-das-aguas", address: "Rua das Acacias, 120", location: { lat: -8.086, lng: -34.944 }, hours: "07h as 19h", phone: "(81) 3333-0101", status: "aberto", services: ["Acolhimento", "Vacinacao", "Teste rapido"] },
  { id: "res-02", name: "UPA Aurora 24h", kind: "upa", regionId: "nova-aurora", address: "Av. Central, 850", location: { lat: -8.081, lng: -34.904 }, hours: "24 horas", phone: "(81) 3333-0202", status: "plantao", services: ["Urgencia", "Hidratacao", "Observacao"] },
  { id: "res-03", name: "Base Defesa Civil", kind: "defesa_civil", regionId: "vila-esperanca", address: "Praca da Uniao, 18", location: { lat: -8.104, lng: -34.948 }, hours: "Plantao 24h", phone: "199", status: "plantao", services: ["Resgate", "Vistoria", "Abrigo temporario"] },
  { id: "res-04", name: "Ponto Seguro Mangueiras", kind: "abrigo", regionId: "parque-das-mangueiras", address: "Escola Municipal Sementes", location: { lat: -8.100, lng: -34.928 }, hours: "Ativado em emergencia", phone: "(81) 3333-0404", status: "atencao", services: ["Abrigo", "Agua potavel", "Primeiros socorros"] },
  { id: "res-05", name: "Casa Comunitaria do Sol", kind: "apoio_comunitario", regionId: "morro-do-sol", address: "Ladeira do Horizonte, 66", location: { lat: -8.078, lng: -34.923 }, hours: "08h as 20h", phone: "(81) 3333-0505", status: "aberto", services: ["Orientacao", "Cadastro", "Apoio a idosos"] },
];

export const recommendations: Recommendation[] = [
  { id: "rec-01", title: "Evite a agua do alagamento", description: "Nao atravesse areas inundadas. Se o contato for inevitavel, use botas e lave a pele com agua limpa e sabao.", audience: "morador", scenarios: ["rain", "postFlood"], minimumSeverity: "alto", category: "seguranca", timeframe: "Agora", cta: "Ver rota segura" },
  { id: "rec-02", title: "Proteja a agua de consumo", description: "Use agua engarrafada ou ferva por pelo menos um minuto quando houver suspeita de contaminacao.", audience: "todos", scenarios: ["postFlood"], minimumSeverity: "moderado", category: "saude", timeframe: "Proximas 48h", cta: "Abrir orientacao" },
  { id: "rec-03", title: "Vistoria de focos prioritarios", description: "ACS devem visitar primeiro os quarteiroes com agua residual e maior pressao epidemiologica.", audience: "acs", scenarios: ["stable", "postFlood"], minimumSeverity: "alto", category: "mobilizacao", timeframe: "Em ate 24h", cta: "Iniciar rota" },
  { id: "rec-04", title: "Desobstrua pontos de drenagem", description: "Mobilize a equipe urbana nos reportes validados antes do pico de chuva.", audience: "gestao", scenarios: ["stable", "rain"], minimumSeverity: "moderado", category: "gestao", timeframe: "Antes do pico", cta: "Despachar equipe" },
  { id: "rec-05", title: "Elimine recipientes com agua", description: "Esvazie, lave e cubra recipientes. Registre com foto os focos que dependem do poder publico.", audience: "morador", scenarios: ["stable", "postFlood"], minimumSeverity: "baixo", category: "mobilizacao", timeframe: "Hoje", cta: "Fazer reporte" },
  { id: "rec-06", title: "Procure atendimento se houver sintomas", description: "Febre, dor intensa, vomitos ou contato com agua contaminada exigem avaliacao de saude.", audience: "todos", scenarios: ["postFlood"], minimumSeverity: "alto", category: "saude", timeframe: "Sem demora", cta: "Encontrar unidade" },
];

export const severityDetails: Record<Severity, { label: string; color: string; description: string }> = {
  baixo: { label: "Baixo", color: "#65d6a6", description: "Rotina preventiva e observacao." },
  moderado: { label: "Moderado", color: "#f5c65c", description: "Atencao e preparacao recomendadas." },
  alto: { label: "Alto", color: "#ff9b62", description: "Acao preventiva imediata." },
  critico: { label: "Critico", color: "#ff667d", description: "Resposta coordenada e urgente." },
};

const clamp = (value: number) => Math.max(0, Math.min(100, value));
const round1 = (value: number) => Math.round(value * 10) / 10;

export function getSeverity(score: number): Severity {
  const normalized = clamp(score);
  if (normalized < 30) return "baixo";
  if (normalized < 50) return "moderado";
  if (normalized < 70) return "alto";
  return "critico";
}

const scenarioWeights: Record<ScenarioId, Record<RiskFactorKey, number>> = {
  stable: { clima: 0.22, territorio: 0.32, saneamento: 0.28, saude: 0.18 },
  rain: { clima: 0.38, territorio: 0.30, saneamento: 0.20, saude: 0.12 },
  postFlood: { clima: 0.22, territorio: 0.24, saneamento: 0.34, saude: 0.20 },
};

/**
 * Calcula um indice explicavel de 0 a 100. `reportsCount` permite que a UI
 * simule novos reportes sem alterar a base; omitido, usa o cenario selecionado.
 */
export function calculateRisk(region: Region, scenarioId: ScenarioId, reportsCount?: number): RiskResult {
  const metrics = region.scenarioMetrics[scenarioId];
  const weights = scenarioWeights[scenarioId];
  const reportVolume = reportsCount ?? metrics.reports;

  const climate = clamp(
    (metrics.rainfall24h / 100) * 45 +
    (metrics.rainfall72h / 220) * 25 +
    metrics.soilSaturation * 0.2 +
    metrics.streamLevel * 0.1,
  );
  const territory = clamp(
    (100 - region.drainageCapacity) * 0.35 +
    region.floodHistory * 0.25 +
    region.imperviousSurface * 0.2 +
    region.terrainExposure * 0.2,
  );
  const sanitation = clamp(
    (100 - region.sanitationCoverage) * 0.55 +
    metrics.standingWater * 0.2 +
    clamp((reportVolume / 16) * 100) * 0.25,
  );
  const health = clamp(region.epidemiologicalPressure * 0.45 + metrics.diseasePressure * 0.55);

  const rawFactors: Array<[RiskFactorKey, string, number, string]> = [
    ["clima", "Clima e agua", climate, `${metrics.rainfall24h} mm em 24h, solo ${metrics.soilSaturation}% saturado e canal a ${metrics.streamLevel}%.`],
    ["territorio", "Territorio", territory, `Drenagem em ${region.drainageCapacity}% e exposicao do terreno em ${region.terrainExposure}%.`],
    ["saneamento", "Saneamento e reportes", sanitation, `${region.sanitationCoverage}% de cobertura, agua parada em ${metrics.standingWater}% e ${reportVolume} reportes ativos.`],
    ["saude", "Pressao epidemiologica", health, `Historico local ${region.epidemiologicalPressure}/100 e pressao do cenario ${metrics.diseasePressure}/100.`],
  ];

  const factors: RiskFactor[] = rawFactors.map(([key, label, value, explanation]) => ({
    key,
    label,
    value: round1(value),
    weight: Math.round(weights[key] * 100),
    contribution: round1(value * weights[key]),
    explanation,
  }));
  const score = Math.round(clamp(factors.reduce((sum, factor) => sum + factor.contribution, 0)));
  const severity = getSeverity(score);
  const leading = [...factors].sort((a, b) => b.contribution - a.contribution)[0];

  return {
    score,
    severity,
    factors,
    trend: metrics.trend,
    summary: `${severityDetails[severity].label}: ${leading.label.toLowerCase()} e o principal fator neste cenario.`,
  };
}

export const riskByScenario: Record<ScenarioId, Record<string, RiskResult>> = Object.fromEntries(
  scenarios.map((scenario) => [
    scenario.id,
    Object.fromEntries(regions.map((region) => [region.id, calculateRisk(region, scenario.id)])),
  ]),
) as Record<ScenarioId, Record<string, RiskResult>>;

const severityRank: Record<Severity, number> = { baixo: 0, moderado: 1, alto: 2, critico: 3 };

export function getRecommendations(
  region: Region,
  scenarioId: ScenarioId,
  audience: Audience = "todos",
): Recommendation[] {
  const currentRank = severityRank[calculateRisk(region, scenarioId).severity];
  return recommendations.filter((item) =>
    item.scenarios.includes(scenarioId) &&
    currentRank >= severityRank[item.minimumSeverity] &&
    (audience === "todos" || item.audience === "todos" || item.audience === audience),
  );
}

