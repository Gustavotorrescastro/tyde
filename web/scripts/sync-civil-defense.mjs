import { readFile, rename, writeFile } from "node:fs/promises";
import { aggregateCivilDefenseCsv } from "../lib/civil-defense-occurrences.js";
import { fetchWithRetry } from "./lib/retry.mjs";

const PACKAGE_URL = "https://dados.recife.pe.gov.br/api/3/action/package_show?id=registro-de-atendimentos-da-defesa-civil";
const OUTPUT_URL = new URL("../app/civil-defense-snapshots.json", import.meta.url);
const RESOURCE_PAGE = "https://dados.recife.pe.gov.br/dataset/registro-de-atendimentos-da-defesa-civil";
const FIRST_YEAR = 2023;
const CURRENT_YEAR = new Date().getUTCFullYear();
const neighborhoods = (await import("../app/recife-neighborhoods-map.json", { with: { type: "json" } }))
  .default.features.map((feature) => ({ code: feature.properties.code, name: feature.properties.name }));

function invariant(condition, message) {
  if (!condition) throw new Error(message);
}

async function fetchJson(url) {
  const response = await fetchWithRetry(url, { headers: { Accept: "application/json" } }, { timeoutMs: 30_000 });
  invariant(response.ok, `HTTP ${response.status} while fetching ${url}`);
  return response.json();
}

async function fetchCsv(url) {
  const response = await fetchWithRetry(url, { headers: { Accept: "text/csv, text/plain" } }, { timeoutMs: 90_000 });
  invariant(response.ok, `HTTP ${response.status} while fetching ${url}`);
  const buffer = await response.arrayBuffer();
  invariant(buffer.byteLength <= 30_000_000, `CSV exceeds the 30 MB safety limit: ${url}`);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(buffer); }
  catch { return new TextDecoder("windows-1252").decode(buffer); }
}

async function readExisting() {
  try { return JSON.parse(await readFile(OUTPUT_URL, "utf8")); }
  catch { return { metadata: {}, snapshots: {} }; }
}

const catalog = await fetchJson(PACKAGE_URL);
invariant(catalog.success && Array.isArray(catalog.result?.resources), "Defesa Civil CKAN catalog is unavailable");
const resourcesByYear = new Map();
for (const resource of catalog.result.resources) {
  const match = /^Atendimentos (20\d{2})$/.exec(String(resource.name ?? "").trim());
  if (!match || !resource.id || !resource.url || !resource.datastore_active) continue;
  const year = Number(match[1]);
  if (year < FIRST_YEAR || year > CURRENT_YEAR) continue;
  const resources = resourcesByYear.get(year) ?? [];
  resources.push(resource);
  resourcesByYear.set(year, resources);
}

const previous = await readExisting();
const snapshots = { ...(previous.snapshots ?? {}) };
let changed = false;

for (let year = FIRST_YEAR; year <= CURRENT_YEAR; year += 1) {
  const candidates = (resourcesByYear.get(year) ?? []).sort((left, right) =>
    String(right.last_modified ?? "").localeCompare(String(left.last_modified ?? "")));
  let accepted = false;

  for (const resource of candidates) {
    const current = snapshots[year];
    if (current?.source?.resourceId === resource.id
      && current.source.resourceModified === resource.last_modified
      && current.source.resourceHash === (resource.hash ?? null)) {
      accepted = true;
      break;
    }

    try {
      const csv = await fetchCsv(resource.url);
      const aggregate = aggregateCivilDefenseCsv(csv, year, neighborhoods);
      if (!aggregate.matchedRecords || !aggregate.lastRecordDate?.startsWith(String(year))) {
        console.warn(`Defesa Civil ${year}: resource ${resource.id} has no valid records for that year.`);
        continue;
      }

      snapshots[year] = {
        ...aggregate,
        source: {
          name: "Prefeitura do Recife · Registro de Atendimentos da Defesa Civil",
          url: RESOURCE_PAGE,
          importedAt: new Date().toISOString(),
          granularity: "Bairro informado no registro; sem coordenadas publicadas",
          resourceId: resource.id,
          resourceModified: resource.last_modified ?? null,
          resourceHash: resource.hash ?? null,
        },
      };
      changed = true;
      accepted = true;
      console.log(`Defesa Civil ${year}: ${aggregate.matchedRecords} records through ${aggregate.lastRecordDate}.`);
      break;
    } catch (error) {
      console.warn(`Defesa Civil ${year}: skipped resource ${resource.id}: ${error instanceof Error ? error.message : error}`);
    }
  }

  if (!accepted && !snapshots[year]) console.log(`Defesa Civil ${year}: no complete annual dataset is published yet.`);
}

invariant(Object.keys(snapshots).length > 0, "No valid civil-defense snapshots are available");
if (!changed) {
  console.log("Defesa Civil snapshots are already current.");
} else {
  const availableYears = Object.keys(snapshots).map(Number).sort((left, right) => right - left);
  const output = {
    metadata: {
      generatedAt: new Date().toISOString(),
      packageUrl: PACKAGE_URL,
      availableYears,
      latestYear: availableYears[0],
    },
    snapshots,
  };
  const temporaryUrl = new URL("../app/civil-defense-snapshots.json.tmp", import.meta.url);
  await writeFile(temporaryUrl, `${JSON.stringify(output)}\n`, "utf8");
  await rename(temporaryUrl, OUTPUT_URL);
  console.log(`Published valid annual datasets: ${availableYears.join(", ")}`);
}
