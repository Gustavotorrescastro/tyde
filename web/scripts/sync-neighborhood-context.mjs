import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { unzipSync } from "fflate";
import { fetchApacRainfall } from "../lib/apac-client.js";
import { APAC_LAYER_URL, rainfallFromApac } from "../lib/live-rainfall.js";
import { fetchWithRetry } from "./lib/retry.mjs";

const RECIFE_IBGE_CODE = "2611606";
const IBGE_BASE = "https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/Agregados_por_Setores_Censitarios/Agregados_por_Bairro_csv/";
const RECIFE_HEALTH_PACKAGE = "https://dados.recife.pe.gov.br/api/3/action/package_show?id=casos-de-dengue-zika-e-chikungunya";
const DATASTORE_SEARCH = "https://dados.recife.pe.gov.br/api/3/action/datastore_search";
const GEOGRAPHY_URL = new URL("../app/recife-neighborhoods.json", import.meta.url);
const OUTPUT_URL = new URL("../app/neighborhood-context.json", import.meta.url);
const HISTORY_DIR_URL = new URL("../app/data-history/", import.meta.url);
const HISTORY_INDEX_URL = new URL("index.json", HISTORY_DIR_URL);

const WATER_TOTAL_KEYS = range("V00111", "V00118");
const SEWER_TOTAL_KEYS = range("V00309", "V00316");
const WASTE_TOTAL_KEYS = range("V00397", "V00402");
const EXPECTED_AGRAVO_CODES = {
  dengue: "A90",
  chikungunya: "A920",
  zika: "A928",
};
const NEIGHBORHOOD_ALIASES = new Map([
  ["COHAB IBURA DE CIMA", "COHAB"],
  ["ALTO JOS DO PINHO", "ALTO JOSE DO PINHO"],
  ["CAMPO GRANE", "CAMPO GRANDE"],
  ["CORREGO JENIPAPO", "CORREGO DO JENIPAPO"],
  ["FUNDO", "FUNDAO"],
  ["GUAB", "GUABIRABA"],
  ["GUABIR", "GUABIRABA"],
  ["HIPDROMO", "HIPODROMO"],
  ["JIQU", "JIQUIA"],
  ["SITIO DOS PINTOS", "SITIO DOS PINTOS SAO BRAS"],
  ["VASC", "VASCO DA GAMA"],
  ["VASCO", "VASCO DA GAMA"],
]);

function invariant(condition, message) {
  if (!condition) throw new Error(message);
}

function range(first, last) {
  const prefix = first[0];
  const start = Number(first.slice(1));
  const end = Number(last.slice(1));
  return Array.from({ length: end - start + 1 }, (_, index) => `${prefix}${String(start + index).padStart(5, "0")}`);
}

function normalizeName(value) {
  const normalized = String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .toLocaleUpperCase("pt-BR");
  return NEIGHBORHOOD_ALIASES.get(normalized) ?? normalized;
}

function number(value) {
  const parsed = Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(parsed) ? parsed : 0;
}

function sum(row, keys) {
  return keys.reduce((total, key) => total + number(row[key]), 0);
}

function percent(numerator, denominator) {
  return denominator > 0 ? Number(((numerator / denominator) * 100).toFixed(1)) : null;
}

function average(values) {
  const valid = values.filter(Number.isFinite);
  return valid.length ? Number((valid.reduce((total, value) => total + value, 0) / valid.length).toFixed(1)) : null;
}

function parseCsvLine(line) {
  const values = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === ";" && !quoted) {
      values.push(value);
      value = "";
    } else {
      value += character;
    }
  }
  values.push(value.replace(/\r$/, ""));
  return values;
}

async function fetchJson(url) {
  const response = await fetchWithRetry(url, { headers: { Accept: "application/json" } }, { timeoutMs: 45_000 });
  if (!response.ok) throw new Error(`HTTP ${response.status} while fetching ${url}`);
  return response.json();
}

async function fetchText(url) {
  const response = await fetchWithRetry(url, { headers: { Accept: "text/html, text/plain" } }, { timeoutMs: 45_000 });
  if (!response.ok) throw new Error(`HTTP ${response.status} while fetching ${url}`);
  return response.text();
}

async function fetchZipCsv(url) {
  const response = await fetchWithRetry(url, {}, { timeoutMs: 90_000 });
  if (!response.ok) throw new Error(`HTTP ${response.status} while fetching ${url}`);
  const archive = unzipSync(new Uint8Array(await response.arrayBuffer()));
  const csvEntry = Object.entries(archive).find(([name]) => name.toLowerCase().endsWith(".csv"));
  invariant(csvEntry, `ZIP has no CSV: ${url}`);
  return new TextDecoder("windows-1252").decode(csvEntry[1]);
}

function latestIbgeFile(directoryHtml, prefix) {
  const pattern = new RegExp(`${prefix}_BR_(\\d{8})\\.zip`, "g");
  const matches = [...directoryHtml.matchAll(pattern)].map((match) => ({ filename: match[0], date: match[1] }));
  matches.sort((left, right) => right.date.localeCompare(left.date));
  invariant(matches.length > 0, `IBGE file not found in directory listing: ${prefix}`);
  return { filename: matches[0].filename, date: matches[0].date, url: new URL(matches[0].filename, IBGE_BASE).toString() };
}

function rowsForRecife(csv) {
  const lines = csv.split(/\n/);
  const headers = parseCsvLine(lines[0]);
  return lines
    .slice(1)
    .filter((line) => line.startsWith(`"${RECIFE_IBGE_CODE}`))
    .map((line) => {
      const values = parseCsvLine(line);
      return Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]));
    });
}

function diseaseForResource(name) {
  if (/dengue/i.test(name)) return "dengue";
  if (/chikungunya/i.test(name)) return "chikungunya";
  if (/zika/i.test(name)) return "zika";
  return null;
}

function normalizeAgravoCode(value) {
  return String(value ?? "").trim().toLocaleUpperCase("pt-BR").replace(/[^A-Z0-9]/g, "");
}

function yearForResource(name) {
  const match = name.match(/\b(20\d{2})\b/);
  return match ? Number(match[1]) : null;
}

async function aggregateResource(resource) {
  const counts = new Map();
  const observedAgravoCodes = new Set();
  const limit = 5_000;
  let offset = 0;
  let total = Infinity;
  let acceptedRecords = 0;
  const schemaUrl = new URL(DATASTORE_SEARCH);
  schemaUrl.searchParams.set("resource_id", resource.id);
  schemaUrl.searchParams.set("limit", "0");
  const schemaPayload = await fetchJson(schemaUrl);
  const neighborhoodField = schemaPayload.result.fields.find((field) => field.id.toLocaleLowerCase() === "nm_bairro")?.id;
  const agravoField = schemaPayload.result.fields.find((field) => field.id.toLocaleLowerCase() === "id_agravo")?.id;
  invariant(neighborhoodField, `Resource has no neighborhood field: ${resource.name}`);
  invariant(agravoField, `Resource has no agravo field: ${resource.name}`);
  while (offset < total) {
    const url = new URL(DATASTORE_SEARCH);
    url.searchParams.set("resource_id", resource.id);
    url.searchParams.set("fields", `${neighborhoodField},${agravoField}`);
    url.searchParams.set("limit", String(limit));
    url.searchParams.set("offset", String(offset));
    const payload = await fetchJson(url);
    invariant(payload.success, `CKAN datastore failed for ${resource.name}`);
    total = payload.result.total;
    for (const record of payload.result.records) {
      const rawAgravoCode = String(record[agravoField] ?? "").trim();
      if (rawAgravoCode) observedAgravoCodes.add(rawAgravoCode);
      if (normalizeAgravoCode(rawAgravoCode) !== EXPECTED_AGRAVO_CODES[resource.disease]) continue;
      const name = normalizeName(record[neighborhoodField]);
      if (name) {
        counts.set(name, (counts.get(name) ?? 0) + 1);
        acceptedRecords += 1;
      }
    }
    offset += payload.result.records.length;
    if (payload.result.records.length === 0) break;
  }
  return {
    counts,
    sourceRecords: total,
    acceptedRecords,
    excludedRecords: total - acceptedRecords,
    observedAgravoCodes: [...observedAgravoCodes].sort(),
    status: acceptedRecords > 0 ? "VALID" : "EXCLUDED_AGRAVO_MISMATCH",
  };
}

async function mapConcurrent(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function run() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => run()));
  return results;
}

const geography = JSON.parse(await readFile(GEOGRAPHY_URL, "utf8"));
const officialNames = new Map(geography.features.map((feature) => [normalizeName(feature.properties.name), feature.properties.name]));

console.log("IBGE: downloading neighborhood population and sanitation aggregates...");
const ibgeDirectory = await fetchText(IBGE_BASE);
const ibgeBasic = latestIbgeFile(ibgeDirectory, "Agregados_por_bairros_basico");
const ibgeSanitation = latestIbgeFile(ibgeDirectory, "Agregados_por_bairros_caracteristicas_domicilio2");
const IBGE_BASIC_URL = ibgeBasic.url;
const IBGE_SANITATION_URL = ibgeSanitation.url;
const [basicCsv, sanitationCsv] = await Promise.all([fetchZipCsv(IBGE_BASIC_URL), fetchZipCsv(IBGE_SANITATION_URL)]);
const basicRows = rowsForRecife(basicCsv);
const sanitationRows = rowsForRecife(sanitationCsv);
const populationByName = new Map(basicRows.map((row) => [normalizeName(row.NM_BAIRRO), number(row.v0001)]));
const sanitationByName = new Map(sanitationRows.map((row) => {
  const waterTotal = sum(row, WATER_TOTAL_KEYS);
  const sewerTotal = sum(row, SEWER_TOTAL_KEYS);
  const wasteTotal = sum(row, WASTE_TOTAL_KEYS);
  const waterCoveragePercent = percent(number(row.V00111), waterTotal);
  const sewerCoveragePercent = percent(number(row.V00309) + number(row.V00310), sewerTotal);
  const wasteCollectionPercent = percent(number(row.V00397) + number(row.V00398), wasteTotal);
  return [normalizeName(row.NM_BAIRRO), {
    index: average([waterCoveragePercent, sewerCoveragePercent, wasteCollectionPercent]),
    waterCoveragePercent,
    sewerCoveragePercent,
    wasteCollectionPercent,
    households: Math.max(waterTotal, sewerTotal, wasteTotal),
  }];
}));

const missingIbge = [...officialNames.keys()].filter((name) => !sanitationByName.has(name) || !populationByName.has(name));
invariant(missingIbge.length === 0, `IBGE data missing for Recife neighborhoods: ${missingIbge.join(", ")}`);

console.log("APAC: downloading Recife rain gauges...");
const apac = await fetchApacRainfall(45_000);
const { rainfalls, stationCount } = rainfallFromApac(apac, geography);

console.log("Dados Recife: aggregating neighborhood epidemiological history without downloading personal fields...");
const healthPackage = await fetchJson(RECIFE_HEALTH_PACKAGE);
const publishedResources = healthPackage.result.resources
  .map((resource) => ({ ...resource, disease: diseaseForResource(resource.name), year: yearForResource(resource.name) }))
  .filter((resource) => resource.datastore_active && resource.disease && resource.year >= 2021);
const publishedPairs = new Set(publishedResources.map((resource) => `${resource.year}:${resource.disease}`));
const YEARS = [];
for (let year = 2021; year <= new Date().getUTCFullYear(); year += 1) {
  if (!["dengue", "chikungunya", "zika"].every((disease) => publishedPairs.has(`${year}:${disease}`))) break;
  YEARS.push(year);
}
invariant(YEARS.length >= 5, `Only ${YEARS.length} complete epidemiology years available since 2021`);
const resources = publishedResources.filter((resource) => YEARS.includes(resource.year));
invariant(resources.length === YEARS.length * 3, `Expected one resource per disease/year, found ${resources.length}`);
const resourceAggregates = await mapConcurrent(resources, 3, aggregateResource);
const epidemiologyAvailability = Object.fromEntries(YEARS.map((year) => [year, {
  dengue: false,
  chikungunya: false,
  zika: false,
}]));
resources.forEach((resource, index) => {
  epidemiologyAvailability[resource.year][resource.disease] = resourceAggregates[index].status === "VALID";
});
const epidemiologyDataGaps = resources.flatMap((resource, index) => {
  const aggregate = resourceAggregates[index];
  if (aggregate.status === "VALID") return [];
  return [`${resource.name.trim()}: recurso excluído porque ID_AGRAVO (${aggregate.observedAgravoCodes.join(", ") || "vazio"}) não corresponde a ${resource.disease}.`];
});

const epidemiologyByName = new Map([...officialNames.keys()].map((name) => [name, Object.fromEntries(YEARS.map((year) => [year, { dengue: 0, chikungunya: 0, zika: 0 }]))]));
const unmatchedEpidemiologyNames = new Set();
resources.forEach((resource, index) => {
  for (const [rawName, count] of resourceAggregates[index].counts) {
    if (!epidemiologyByName.has(rawName)) {
      unmatchedEpidemiologyNames.add(rawName);
      continue;
    }
    epidemiologyByName.get(rawName)[resource.year][resource.disease] += count;
  }
});

const neighborhoods = geography.features.map((feature) => {
  const normalizedName = normalizeName(feature.properties.name);
  const population = populationByName.get(normalizedName);
  const byYear = epidemiologyByName.get(normalizedName);
  const totals = { dengue: 0, chikungunya: 0, zika: 0 };
  for (const year of YEARS) {
    for (const disease of Object.keys(totals)) totals[disease] += byYear[year][disease];
  }
  const totalRecords = totals.dengue + totals.chikungunya + totals.zika;
  const annualAverageRecordsPer100k = population > 0
    ? Number(((totalRecords / YEARS.length / population) * 100_000).toFixed(1))
    : null;
  const rainfall = rainfalls[feature.properties.code];
  return {
    code: feature.properties.code,
    name: feature.properties.name,
    population2022: population,
    sanitation: {
      ...sanitationByName.get(normalizedName),
      status: "CACHED",
      referenceYear: 2022,
      granularity: "NEIGHBORHOOD",
    },
    rainfall,
    epidemiology: {
      totalRecords,
      totals,
      byYear,
      availability: epidemiologyAvailability,
      annualAverageRecordsPer100k,
      period: { startYear: YEARS[0], endYear: YEARS.at(-1) },
      status: "CACHED",
      granularity: "NEIGHBORHOOD",
      dataGaps: epidemiologyDataGaps,
      note: "Contagem agregada de registros dos conjuntos municipais; não representa diagnóstico, incidência clínica validada ou risco atual.",
    },
  };
});

const payload = {
  metadata: {
    generatedAt: new Date().toISOString(),
    neighborhoodCount: neighborhoods.length,
    methodologyVersion: "1.1.0",
    sources: {
      population: {
        name: "IBGE - Censo Demográfico 2022, Agregados por Bairros",
        url: IBGE_BASIC_URL,
        fileDate: ibgeBasic.date,
        granularity: "NEIGHBORHOOD",
        referenceYear: 2022,
      },
      sanitation: {
        name: "IBGE - Censo Demográfico 2022, Agregados por Bairros",
        url: IBGE_SANITATION_URL,
        fileDate: ibgeSanitation.date,
        granularity: "NEIGHBORHOOD",
        calculation: "Média simples das coberturas de rede geral de água, esgotamento adequado (rede/pluvial ou fossa ligada à rede) e coleta de lixo.",
      },
      rainfall: {
        name: "APAC/SIRH - Monitoramento das Chuvas em PE, acumulado 24 h",
        url: APAC_LAYER_URL,
        granularity: "STATION_TO_NEIGHBORHOOD_IDW",
        stationCount,
      },
      epidemiology: {
        name: "Prefeitura do Recife - Casos de Dengue, Zika e Chikungunya",
        url: "https://dados.recife.pe.gov.br/dataset/casos-de-dengue-zika-e-chikungunya",
        granularity: "NEIGHBORHOOD",
        period: `${YEARS[0]}-${YEARS.at(-1)}`,
        privacy: "A sincronização solicita apenas NM_BAIRRO e ID_AGRAVO; nenhum campo individual é armazenado.",
        dataGaps: epidemiologyDataGaps,
        resources: resources.map((resource, index) => {
          const aggregate = resourceAggregates[index];
          return {
            id: resource.id,
            name: resource.name.trim(),
            year: resource.year,
            disease: resource.disease,
            sourceRecords: aggregate.sourceRecords,
            acceptedRecords: aggregate.acceptedRecords,
            excludedRecords: aggregate.excludedRecords,
            observedAgravoCodes: aggregate.observedAgravoCodes,
            status: aggregate.status,
          };
        }),
      },
    },
    unmatchedEpidemiologyNames: [...unmatchedEpidemiologyNames].sort(),
    explicitNeighborhoodAliases: Object.fromEntries(NEIGHBORHOOD_ALIASES),
  },
  neighborhoods,
};

invariant(neighborhoods.length === 94, `Expected 94 neighborhoods, found ${neighborhoods.length}`);
invariant(neighborhoods.every((item) => item.population2022 > 0), "Every neighborhood must have a positive IBGE population");
invariant(neighborhoods.every((item) => item.sanitation.index !== null), "Every neighborhood must have sanitation data");
invariant(neighborhoods.every((item) => item.rainfall.rainfall24hMm !== null), "Every neighborhood must have rainfall data");
invariant(neighborhoods.every((item) => item.epidemiology.totalRecords >= 0), "Every neighborhood must have epidemiology history");

await writeFile(OUTPUT_URL, `${JSON.stringify(payload)}\n`, "utf8");
await mkdir(HISTORY_DIR_URL, { recursive: true });
const snapshotFile = `neighborhood-context-${payload.metadata.generatedAt.replace(/[:.]/g, "-")}.json`;
await writeFile(new URL(snapshotFile, HISTORY_DIR_URL), `${JSON.stringify(payload)}\n`, "utf8");
let historyIndex = { schemaVersion: "1.0.0", snapshots: [] };
try {
  historyIndex = JSON.parse(await readFile(HISTORY_INDEX_URL, "utf8"));
} catch {
  // The first synchronized cycle creates the archive index.
}
const previousSnapshots = historyIndex.snapshots;
historyIndex.snapshots = [
  {
    generatedAt: payload.metadata.generatedAt,
    methodologyVersion: payload.metadata.methodologyVersion,
    neighborhoodCount: payload.metadata.neighborhoodCount,
    file: snapshotFile,
  },
  ...historyIndex.snapshots.filter((item) => item.generatedAt !== payload.metadata.generatedAt),
].slice(0, 30);
const retainedFiles = new Set(historyIndex.snapshots.map((item) => item.file));
for (const old of previousSnapshots) {
  if (!retainedFiles.has(old.file) && /^neighborhood-context-[\dTZ-]+\.json$/.test(old.file)) {
    await unlink(new URL(old.file, HISTORY_DIR_URL)).catch(() => undefined);
  }
}
await writeFile(HISTORY_INDEX_URL, `${JSON.stringify(historyIndex, null, 2)}\n`, "utf8");
console.log(`Saved standardized context for ${neighborhoods.length} Recife neighborhoods to ${OUTPUT_URL.pathname}`);
console.log(`Archived synchronized cycle in ${new URL(snapshotFile, HISTORY_DIR_URL).pathname}`);
console.log(`APAC stations used: ${stationCount}; unmatched epidemiology labels: ${unmatchedEpidemiologyNames.size}`);
