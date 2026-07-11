import { writeFile } from "node:fs/promises";

const year = Number(process.env.EPIDEMIOLOGY_YEAR ?? 2026);
const weekStart = Number(process.env.EPIDEMIOLOGY_WEEK_START ?? 1);
const weekEnd = Number(process.env.EPIDEMIOLOGY_WEEK_END ?? 26);
const concurrency = Number(process.env.EPIDEMIOLOGY_CONCURRENCY ?? 6);

const diseases = ["dengue", "chikungunya", "zika"];
const ibgeMunicipalitiesUrl = "https://servicodados.ibge.gov.br/api/v1/localidades/estados/26/municipios?orderBy=nome";
const infoDengueApiUrl = "https://info.dengue.mat.br/api/alertcity";
const outputUrl = new URL("../app/epidemiology.json", import.meta.url);

const stateTotals = {
  dengue: {
    notified: 31579,
    probable: 16775,
    confirmed: 6153,
    discarded: 14804,
    severe: 471,
    incidence100k: 175.4,
  },
  chikungunya: {
    notified: 4347,
    probable: 2327,
    confirmed: 195,
    discarded: 2020,
    severe: null,
    incidence100k: 24.3,
  },
  zika: {
    notified: 745,
    probable: 122,
    confirmed: 0,
    discarded: 626,
    severe: null,
    incidence100k: 1.3,
  },
};

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function fetchJson(url, attempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      return await response.json();
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await wait(300 * attempt);
    }
  }
  throw lastError;
}

function numberOrNull(value) {
  const numeric = Number(value);
  return value === null || value === undefined || Number.isNaN(numeric) ? null : numeric;
}

function normalizeLatest(records) {
  if (!Array.isArray(records) || records.length === 0) return null;
  const latest = [...records].sort((left, right) => Number(right.SE) - Number(left.SE))[0];
  const epidemiologicalWeek = Number(latest.SE) % 100;

  return {
    week: epidemiologicalWeek,
    year: Math.floor(Number(latest.SE) / 100),
    weekStartDate: new Date(Number(latest.data_iniSE)).toISOString().slice(0, 10),
    reportedCasesWeek: numberOrNull(latest.casos),
    estimatedCasesWeek: numberOrNull(latest.casos_est),
    estimatedCasesMin: numberOrNull(latest.casos_est_min),
    estimatedCasesMax: numberOrNull(latest.casos_est_max),
    accumulatedNotifications: numberOrNull(latest.notif_accum_year),
    incidence100k: numberOrNull(latest.p_inc100k),
    alertLevel: numberOrNull(latest.nivel),
    reproductionNumber: numberOrNull(latest.Rt),
    population: numberOrNull(latest.pop),
    modelVersion: latest.versao_modelo ?? null,
  };
}

function buildInfoDengueUrl(code, disease) {
  const params = new URLSearchParams({
    geocode: String(code),
    disease,
    format: "json",
    ew_start: String(weekStart),
    ew_end: String(weekEnd),
    ey_start: String(year),
    ey_end: String(year),
  });
  return `${infoDengueApiUrl}?${params}`;
}

const ibgeMunicipalities = await fetchJson(ibgeMunicipalitiesUrl);
const municipalities = ibgeMunicipalities.map((municipality) => ({
  code: String(municipality.id),
  name: municipality.nome,
  diseases: {},
}));

if (!municipalities.some((municipality) => municipality.code === "2605459")) {
  municipalities.push({ code: "2605459", name: "Fernando de Noronha", diseases: {} });
}

municipalities.sort((left, right) => left.name.localeCompare(right.name, "pt-BR"));

const municipalityByCode = new Map(municipalities.map((municipality) => [municipality.code, municipality]));
const tasks = municipalities.flatMap((municipality) => diseases.map((disease) => ({
  code: municipality.code,
  disease,
})));
const failures = [];
let cursor = 0;
let completed = 0;

async function worker() {
  while (cursor < tasks.length) {
    const taskIndex = cursor;
    cursor += 1;
    const task = tasks[taskIndex];

    try {
      const records = await fetchJson(buildInfoDengueUrl(task.code, task.disease));
      municipalityByCode.get(task.code).diseases[task.disease] = normalizeLatest(records);
    } catch (error) {
      municipalityByCode.get(task.code).diseases[task.disease] = null;
      failures.push({ code: task.code, disease: task.disease, message: String(error) });
    }

    completed += 1;
    if (completed % 30 === 0 || completed === tasks.length) {
      console.log(`InfoDengue: ${completed}/${tasks.length}`);
    }
  }
}

await Promise.all(Array.from({ length: Math.max(1, concurrency) }, () => worker()));

const modelVersions = municipalities
  .flatMap((municipality) => Object.values(municipality.diseases))
  .map((record) => record?.modelVersion)
  .filter(Boolean)
  .sort();

const snapshot = {
  meta: {
    generatedAt: new Date().toISOString(),
    period: { year, weekStart, weekEnd },
    modelVersion: modelVersions.at(-1) ?? null,
    municipalityCount: municipalities.length,
    failedRequests: failures.length,
    sources: {
      municipalityAlerts: {
        name: "InfoDengue / Fiocruz",
        url: "https://info.dengue.mat.br/services/api/doc",
        method: "API AlertaDengue por código IBGE e semana epidemiológica",
      },
      stateTotals: {
        name: "CIEVS Pernambuco / SES-PE",
        url: "https://portalcievs.saude.pe.gov.br/docs/Informe%20Epidemiolo%CC%81gico%20Arboviroses_SE%2001%20a%2026_2026.pdf",
        bulletin: "SE 01 a 26/2026",
        publishedAt: "2026-07-08",
        capturedAt: "2026-07-06",
      },
      geography: {
        name: "IBGE",
        url: "https://www.ibge.gov.br/geociencias/organizacao-do-territorio/malhas-territoriais/15774-malhas.html",
      },
    },
  },
  stateTotals,
  municipalities,
  failures,
};

await writeFile(outputUrl, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
console.log(`Snapshot salvo em ${outputUrl.pathname}`);
console.log(`Municípios: ${municipalities.length}; falhas: ${failures.length}`);
