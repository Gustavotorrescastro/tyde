import { writeFile } from "node:fs/promises";
import neighborhoods from "../app/recife-neighborhoods.json" with { type: "json" };
import { buildDisplayGeometry } from "./lib/display-geometry.mjs";

const GEOMETRY_URL = "https://dados.recife.pe.gov.br/dataset/09ae25d3-7330-4fff-af57-9e9191a4c2f6/resource/8d43533d-100b-4de2-9b08-65703d910320/download/distritos-sanitarios-do-recife.geojson";
const MEMBERSHIP_URL = "https://dados.recife.pe.gov.br/api/3/action/datastore_search?resource_id=d8d649d6-5bf7-44af-9686-436162766037&limit=500";
const GEOMETRY_PAGE = "https://dados.recife.pe.gov.br/dataset/distritos-sanitarios/resource/8d43533d-100b-4de2-9b08-65703d910320";
const MEMBERSHIP_PAGE = "https://dados.recife.pe.gov.br/dataset/distritos-sanitarios/resource/d8d649d6-5bf7-44af-9686-436162766037";
const OFFICIAL_MEMBERSHIP_PAGE = "https://www2.recife.pe.gov.br/servico/localizacao-das-usf";
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];
// A tabela CSV atribui quase todos os bairros do DS VII ao VIII e vice-versa.
// A relação publicada pela Secretaria de Saúde e a malha GeoJSON confirmam esta correção.
const DISTRICT_SEVEN_NAMES = new Set([
  "alto jose bonifacio", "alto jose do pinho", "brejo da guabiraba", "brejo de beberibe",
  "brejo do beberibe", "corrego do jenipapo", "guabiraba", "macaxeira", "mangabeira",
  "morro da conceicao", "nova descoberta", "passarinho", "pau ferro", "vasco da gama",
]);
const DISTRICT_EIGHT_NAMES = new Set(["cohab", "ibura", "jordao"]);
const ALIASES = new Map([
  ["sitio dos pintos sao bras", "sitio dos pintos"],
  ["cohab ibura de cima", "cohab"],
]);

function invariant(condition, message) {
  if (!condition) throw new Error(`Distritos sanitários inválidos: ${message}`);
}

function normalize(name) {
  return String(name).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

async function getJson(url) {
  const response = await fetch(url, { headers: { Accept: "application/json, application/geo+json" }, signal: AbortSignal.timeout(30_000) });
  invariant(response.ok, `download falhou (${response.status}): ${url}`);
  return response.json();
}

const [geometry, membership] = await Promise.all([getJson(GEOMETRY_URL), getJson(MEMBERSHIP_URL)]);
invariant(geometry?.type === "FeatureCollection" && geometry.features?.length === 8, "malha não contém 8 distritos");
invariant(membership?.success && membership.result?.total === 94 && membership.result.records?.length === 94, "vínculos não contêm 94 bairros");
invariant(neighborhoods.features.length === 94, "malha de bairros local não contém 94 bairros");

const byName = new Map(neighborhoods.features.map((feature) => [normalize(feature.properties.name), feature]));
invariant(byName.size === 94, "nomes de bairros locais duplicados");
const groups = new Map(ROMAN.map((_, index) => [index + 1, []]));
const assigned = new Set();
for (const record of membership.result.records) {
  const officialName = normalize(record.bairro);
  const district = DISTRICT_SEVEN_NAMES.has(officialName) ? 7
    : DISTRICT_EIGHT_NAMES.has(officialName) ? 8
      : Number(record.distrito_sanitario);
  invariant(groups.has(district), `código distrital desconhecido: ${district}`);
  const feature = byName.get(officialName) ?? byName.get([...ALIASES].find(([, alias]) => alias === officialName)?.[0]);
  invariant(feature, `bairro sem correspondência: ${record.bairro}`);
  invariant(!assigned.has(feature.properties.code), `bairro duplicado: ${record.bairro}`);
  assigned.add(feature.properties.code);
  groups.get(district).push(feature);
}
invariant(assigned.size === 94, `somente ${assigned.size} bairros vinculados`);
invariant(groups.get(7).length === 13 && groups.get(8).length === 3, "DS VII e VIII não correspondem à relação da Secretaria de Saúde");

const features = geometry.features.map((feature) => {
  const number = Number(feature.properties?.cdistscodi);
  invariant(Number.isInteger(number) && groups.has(number), `código da malha inválido: ${number}`);
  invariant(["Polygon", "MultiPolygon"].includes(feature.geometry?.type), `geometria inválida do DS ${number}`);
  const members = groups.get(number);
  invariant(members.length > 0, `DS ${number} sem bairros`);
  return {
    type: "Feature",
    id: `DS-${number}`,
    properties: {
      code: `DS-${number}`,
      name: `Distrito Sanitário ${ROMAN[number - 1]}`,
      districtNumber: number,
      areaKm2: Number(members.reduce((sum, item) => sum + item.properties.areaKm2, 0).toFixed(6)),
      neighborhoodCodes: members.map((item) => item.properties.code).sort((a, b) => Number(a) - Number(b)),
    },
    geometry: feature.geometry,
  };
}).sort((a, b) => a.properties.districtNumber - b.properties.districtNumber);
invariant(new Set(features.map((feature) => feature.id)).size === 8, "códigos distritais duplicados");

const collection = {
  type: "FeatureCollection",
  metadata: {
    source: "Prefeitura do Recife — Portal de Dados Abertos",
    geometryUrl: GEOMETRY_URL,
    geometryPage: GEOMETRY_PAGE,
    membershipUrl: MEMBERSHIP_URL,
    membershipPage: MEMBERSHIP_PAGE,
    membershipReconciliationUrl: OFFICIAL_MEMBERSHIP_PAGE,
    synchronizedAt: new Date().toISOString(),
    districtCount: 8,
    neighborhoodCount: 94,
  },
  features,
};
await Promise.all([
  writeFile(new URL("../app/recife-districts.json", import.meta.url), `${JSON.stringify(collection)}\n`, "utf8"),
  writeFile(new URL("../app/recife-districts-map.json", import.meta.url), `${JSON.stringify(buildDisplayGeometry(collection))}\n`, "utf8"),
]);
console.log(`8 distritos e ${assigned.size} bairros oficiais sincronizados`);
