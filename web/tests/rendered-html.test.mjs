import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

const EXPECTED_RECIFE_BBOX = [
  -35.01683583029423,
  -8.155325159397764,
  -34.85755937548369,
  -7.928995066407805,
];

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(
    new Request("http://localhost/", { headers: { accept: "text/html", host: "localhost" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

function visitCoordinates(coordinates, visitor) {
  if (typeof coordinates?.[0] === "number") {
    visitor(coordinates);
    return;
  }

  for (const child of coordinates ?? []) visitCoordinates(child, visitor);
}

function calculateBounds(features) {
  const bounds = [Infinity, Infinity, -Infinity, -Infinity];

  for (const feature of features) {
    visitCoordinates(feature.geometry.coordinates, ([longitude, latitude]) => {
      bounds[0] = Math.min(bounds[0], longitude);
      bounds[1] = Math.min(bounds[1], latitude);
      bounds[2] = Math.max(bounds[2], longitude);
      bounds[3] = Math.max(bounds[3], latitude);
    });
  }

  return bounds;
}

test("renderiza a central territorial dos bairros do Recife", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>[^<]*Recife[^<]*<\/title>/i);
  assert.match(html, /Bairros do Recife/i);
  assert.match(html, /94 bairros/i);
  assert.match(html, /6 RPAs/i);
  assert.match(html, /Traçar rota/i);
  assert.match(html, /Fonte e escala dos dados/i);
  assert.match(html, /Dados Recife/i);
  assert.match(html, /InfoDengue/i);
  assert.doesNotMatch(html, /Cenário demonstrativo|dados simulados|Reportar um risco|codex-preview/i);
});

test("mantem a malha oficial completa e valida dos 94 bairros", async () => {
  const geography = JSON.parse(
    await readFile(new URL("../app/recife-neighborhoods.json", import.meta.url), "utf8"),
  );

  assert.equal(geography.type, "FeatureCollection");
  assert.equal(geography.features.length, 94);
  assert.equal(geography.metadata?.neighborhoodCount, 94);
  assert.match(geography.metadata?.source ?? "", /Prefeitura do Recife/i);

  const codes = geography.features.map((feature) => String(feature.properties?.code ?? "").trim());
  const names = geography.features.map((feature) => String(feature.properties?.name ?? "").normalize("NFKC").trim());
  const normalizedNames = names.map((name) => name.toLocaleLowerCase("pt-BR"));
  const rpas = [...new Set(geography.features.map((feature) => feature.properties?.rpa))].sort((left, right) => left - right);

  assert.ok(codes.every(Boolean), "todo bairro deve ter código");
  assert.ok(names.every(Boolean), "todo bairro deve ter nome");
  assert.equal(new Set(codes).size, 94, "os códigos dos bairros devem ser únicos");
  assert.equal(new Set(normalizedNames).size, 94, "os nomes dos bairros devem ser únicos");
  assert.deepEqual(rpas, [1, 2, 3, 4, 5, 6]);
  assert.ok(
    geography.features.every((feature) => feature.type === "Feature" && feature.geometry?.type === "MultiPolygon"),
    "todos os bairros devem ser MultiPolygon",
  );
  assert.ok(
    geography.features.every((feature) => String(feature.id) === String(feature.properties.code)),
    "o id de cada feature deve corresponder ao código do bairro",
  );

  const calculatedBounds = calculateBounds(geography.features);
  assert.deepEqual(geography.bbox, calculatedBounds, "o bbox publicado deve cobrir exatamente a malha");
  calculatedBounds.forEach((value, index) => {
    assert.ok(
      Math.abs(value - EXPECTED_RECIFE_BBOX[index]) < 1e-10,
      `coordenada ${index} do bbox deve permanecer dentro do recorte oficial do Recife`,
    );
  });
});

test("mantem mapa navegavel, selecao por bairro e roteamento funcional", async () => {
  const [page, mapComponent, globalStyles, packageJson] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/InteractiveMap.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);

  const packageConfig = JSON.parse(packageJson);

  assert.match(page, /recife-neighborhoods\.json/);
  assert.match(page, /Bairros do Recife/);
  assert.match(page, /Dados Recife/);
  assert.match(packageJson, /maplibre-gl/);
  assert.match(mapComponent, /maplibre-gl/);
  assert.match(mapComponent, /router\.project-osrm\.org/);
  assert.match(mapComponent, /navigator\.geolocation/);
  assert.match(mapComponent, /const recifeBounds/);
  assert.match(mapComponent, /const recifeMaxBounds/);
  assert.match(mapComponent, /maxBounds:\s*recifeMaxBounds/);
  assert.match(mapComponent, /fitBounds\(recifeBounds/);
  assert.match(globalStyles, /@keyframes radar-rotate/);
  assert.match(globalStyles, /prefers-reduced-motion:\s*reduce/);
  assert.equal(packageConfig.scripts["data:sync"], "npm run data:territory");
  assert.equal(packageConfig.scripts["data:epidemiology"], "node scripts/sync-epidemiology.mjs");

  for (const layerId of [
    "neighborhood-fill",
    "neighborhood-borders",
    "neighborhood-labels",
    "neighborhood-selected-fill",
    "neighborhood-selected-glow",
    "neighborhood-selected-line",
  ]) {
    assert.match(mapComponent, new RegExp(`id:\\s*["']${layerId}["']`));
  }

  const territorialCode = `${page}\n${mapComponent}`;
  assert.doesNotMatch(territorialCode, /\b185\b/);
  assert.doesNotMatch(territorialCode, /pernambuco-municipios\.json|mainlandBounds|Ver Pernambuco/i);
  assert.doesNotMatch(territorialCode, /municipality-(?:fill|borders|selected|list|search)/i);
  assert.doesNotMatch(territorialCode, /MunicipalityCollection|rankedMunicipalities|visibleMunicipalities|selectMunicipality|municipalityByCode/);
  assert.doesNotMatch(territorialCode, /Buscar município|Município selecionado|Lista de prioridades/i);
  assert.doesNotMatch(territorialCode, /Pernambuco/i);

  await access(new URL("../public/og-recife.png", import.meta.url));
});
