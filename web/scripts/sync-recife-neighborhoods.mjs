import { writeFile } from "node:fs/promises";
import { buildDisplayGeometry } from "./lib/display-geometry.mjs";
import { fetchWithRetry } from "./lib/retry.mjs";

const EXPECTED_NEIGHBORHOOD_COUNT = 94;
const PACKAGE_URL = "https://dados.recife.pe.gov.br/api/3/action/package_show?id=area-urbana";
const OUTPUT_URL = new URL("../app/recife-neighborhoods.json", import.meta.url);
const DISPLAY_OUTPUT_URL = new URL("../app/recife-neighborhoods-map.json", import.meta.url);

function invariant(condition, message) {
  if (!condition) throw new Error(`GeoJSON dos bairros inválido: ${message}`);
}

async function getJson(url) {
  const response = await fetchWithRetry(url, {
    headers: { Accept: "application/geo+json, application/json" },
  }, { timeoutMs: 45_000 });

  if (!response.ok) {
    throw new Error(`Não foi possível consultar a fonte dos bairros: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

async function resolveNeighborhoodResource() {
  const catalog = await getJson(PACKAGE_URL);
  invariant(catalog.success && Array.isArray(catalog.result?.resources), "catálogo CKAN indisponível");
  const resource = catalog.result.resources
    .filter((item) => item.name === "Bairros do Recife" && item.format?.toLowerCase() === "geojson" && item.url)
    .sort((left, right) => String(right.last_modified ?? "").localeCompare(String(left.last_modified ?? "")))[0];
  invariant(resource, "GeoJSON oficial dos bairros não encontrado no catálogo CKAN");
  return resource;
}

function finiteNumber(value, field, code) {
  const number = Number(value);
  invariant(Number.isFinite(number), `${field} ausente ou inválido no bairro ${code ?? "sem código"}`);
  return number;
}

function normalizeFeature(feature, index) {
  invariant(feature?.type === "Feature", `item ${index + 1} não é uma Feature`);
  invariant(feature.geometry?.type === "MultiPolygon", `geometria do item ${index + 1} não é MultiPolygon`);
  invariant(Array.isArray(feature.geometry.coordinates), `coordenadas ausentes no item ${index + 1}`);

  const sourceProperties = feature.properties ?? {};
  const codeNumber = finiteNumber(sourceProperties.CBAIRRCODI, "CBAIRRCODI");
  const code = String(codeNumber);
  const rpa = finiteNumber(sourceProperties.CRPAAACODI, "CRPAAACODI", code);
  const microregion = finiteNumber(sourceProperties.CMICROCODI, "CMICROCODI", code);
  const areaSquareMeters = finiteNumber(
    sourceProperties["DB2GSE.ST_Area(SHAPE)"],
    "DB2GSE.ST_Area(SHAPE)",
    code,
  );
  const name = String(sourceProperties.EBAIRRNOMEOF ?? "").trim();

  invariant(Number.isInteger(codeNumber) && codeNumber > 0, `código ${code} não é um inteiro positivo`);
  invariant(Number.isInteger(rpa) && rpa >= 1 && rpa <= 6, `RPA ${rpa} inválida no bairro ${code}`);
  invariant(Number.isInteger(microregion) && microregion > 0, `microrregião ${microregion} inválida no bairro ${code}`);
  invariant(areaSquareMeters > 0, `área inválida no bairro ${code}`);
  invariant(name.length > 0, `nome oficial ausente no bairro ${code}`);

  return {
    type: "Feature",
    id: code,
    properties: {
      code,
      name,
      rpa,
      microregion,
      areaKm2: Number((areaSquareMeters / 1_000_000).toFixed(6)),
    },
    geometry: feature.geometry,
  };
}

function calculateBoundingBox(features) {
  const bbox = [Infinity, Infinity, -Infinity, -Infinity];

  for (const feature of features) {
    for (const polygon of feature.geometry.coordinates) {
      for (const ring of polygon) {
        invariant(Array.isArray(ring) && ring.length >= 4, `anel inválido no bairro ${feature.id}`);

        for (const position of ring) {
          invariant(Array.isArray(position) && position.length >= 2, `coordenada inválida no bairro ${feature.id}`);
          const longitude = finiteNumber(position[0], "longitude", feature.id);
          const latitude = finiteNumber(position[1], "latitude", feature.id);
          invariant(longitude >= -180 && longitude <= 180, `longitude fora do intervalo no bairro ${feature.id}`);
          invariant(latitude >= -90 && latitude <= 90, `latitude fora do intervalo no bairro ${feature.id}`);

          bbox[0] = Math.min(bbox[0], longitude);
          bbox[1] = Math.min(bbox[1], latitude);
          bbox[2] = Math.max(bbox[2], longitude);
          bbox[3] = Math.max(bbox[3], latitude);
        }
      }
    }
  }

  invariant(bbox.every(Number.isFinite), "não foi possível calcular o bbox");
  return bbox;
}

const resource = await resolveNeighborhoodResource();
const sourceResponse = await fetchWithRetry(resource.url, {
  headers: { Accept: "application/geo+json, application/json" },
}, { timeoutMs: 60_000 });
invariant(sourceResponse.ok, `download falhou (${sourceResponse.status} ${sourceResponse.statusText})`);
const source = await sourceResponse.json();

invariant(source?.type === "FeatureCollection", "a raiz não é uma FeatureCollection");
invariant(Array.isArray(source.features), "features ausentes");
invariant(
  source.features.length === EXPECTED_NEIGHBORHOOD_COUNT,
  `esperados ${EXPECTED_NEIGHBORHOOD_COUNT} bairros, recebidos ${source.features.length}`,
);

const features = source.features.map(normalizeFeature).sort((left, right) => Number(left.id) - Number(right.id));
const uniqueCodes = new Set(features.map((feature) => feature.id));
invariant(uniqueCodes.size === features.length, "existem códigos de bairro duplicados");

const rpas = new Set(features.map((feature) => feature.properties.rpa));
invariant(
  rpas.size === 6 && [1, 2, 3, 4, 5, 6].every((rpa) => rpas.has(rpa)),
  "o conjunto de RPAs não corresponde a 1..6",
);

const snapshot = {
  type: "FeatureCollection",
  bbox: calculateBoundingBox(features),
  metadata: {
    source: "Prefeitura do Recife — Portal de Dados Abertos",
    sourceUrl: resource.url,
    resourcePage: `https://dados.recife.pe.gov.br/dataset/area-urbana/resource/${resource.id}`,
    dataUpdatedAt: resource.last_modified?.slice(0, 10) ?? null,
    synchronizedAt: new Date().toISOString(),
    license: "ODbL-1.0",
    neighborhoodCount: features.length,
  },
  features,
};

await Promise.all([
  writeFile(OUTPUT_URL, `${JSON.stringify(snapshot)}\n`, "utf8"),
  writeFile(DISPLAY_OUTPUT_URL, `${JSON.stringify(buildDisplayGeometry(snapshot))}\n`, "utf8"),
]);

console.log(`Bairros do Recife salvos em ${OUTPUT_URL.pathname}`);
console.log(`Malha web simplificada salva em ${DISPLAY_OUTPUT_URL.pathname}`);
console.log(`Features: ${features.length}; RPAs: ${[...rpas].sort().join(", ")}`);
