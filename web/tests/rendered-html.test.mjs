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

test("renderiza a Rede Bairros Autocuidadores", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>[^<]*Recife[^<]*<\/title>/i);
  assert.match(html, /Painel territorial de saúde/i);
  assert.match(html, /Prioridade de atenção/i);
  assert.match(html, /Rede de sensores do Recife/i);
  assert.match(html, /Sensores instalados[\s\S]*214/i);
  assert.match(html, /Sensores online[\s\S]*190/i);
  assert.match(html, /Semáforos acionados[\s\S]*84/i);
  assert.match(html, /Nós sem resposta[\s\S]*14/i);
  assert.match(html, /information-card/i);
  assert.match(html, /aria-pressed="true"/i);
  assert.match(html, /Arboviroses/i);
  assert.match(html, /Leptospirose/i);
  assert.match(html, /Doenças diarreicas/i);
  assert.match(html, /Grave/i);
  assert.match(html, /Moderada/i);
  assert.match(html, /Leve/i);
  assert.doesNotMatch(html, /Território monitorado|Rede LoRa ativa|Cenário demonstrativo em tempo real|Analisar com IA|Inteligência analítica|Linha do tempo|Comparação territorial|Traçar rota|codex-preview/i);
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

test("mantem mapa navegável, sensores e prioridade sanitária", async () => {
  const [page, mapComponent, globalStyles, packageJson] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/InteractiveMap.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);

  const packageConfig = JSON.parse(packageJson);

  assert.match(page, /recife-neighborhoods\.json/);
  assert.match(page, /sensorsFor/);
  assert.match(page, /Prioridade de atenção/);
  assert.match(page, /Semáforos acionados/);
  assert.match(page, /selectInformationFocus/);
  assert.match(page, /sensorMatchesInformationFocus/);
  assert.match(page, /sensorHighlightMode/);
  assert.match(page, /markerPressure/);
  assert.match(page, /epidemiologicalHistory/);
  assert.match(page, /climateThreat/);
  assert.match(page, /hydrologicalCondition/);
  assert.match(page, /startResize/);
  assert.match(page, /toggleTheme/);
  assert.match(page, /startViewTransition/);
  assert.match(globalStyles, /color: var\(--ink\); background: var\(--canvas\)/);
  assert.match(globalStyles, /@keyframes theme-reveal/);
  assert.match(page, /Todos os bairros/);
  assert.match(page, /Todas as severidades/);
  assert.match(globalStyles, /tyde-logo\.png/);
  assert.match(packageJson, /maplibre-gl/);
  assert.match(mapComponent, /maplibre-gl/);
  assert.match(mapComponent, /sensorsGeoJson/);
  assert.match(mapComponent, /severityColorExpression/);
  assert.match(mapComponent, /sensorColorExpression/);
  assert.match(mapComponent, /SensorHighlightMode/);
  assert.match(mapComponent, /sensorHighlightExpression/);
  assert.match(mapComponent, /sensorOpacityExpression/);
  assert.match(mapComponent, /priorityScore/);
  assert.match(mapComponent, /prioritySeverity/);
  assert.match(mapComponent, /light-basemap/);
  assert.match(mapComponent, /const recifeBounds/);
  assert.match(mapComponent, /const recifeMaxBounds/);
  assert.match(mapComponent, /maxBounds:\s*recifeMaxBounds/);
  assert.match(mapComponent, /fitBounds\(recifeBounds/);
  assert.match(globalStyles, /\.health-signal-legend/);
  assert.match(globalStyles, /\.filter-select/);
  assert.match(globalStyles, /\.network-information/);
  assert.match(globalStyles, /\.information-card\.active/);
  assert.match(globalStyles, /\.panel-resizer/);
  assert.match(globalStyles, /data-theme="light"/);
  assert.doesNotMatch(globalStyles, /radar-rotate|map-radar-sweep/);
  assert.doesNotMatch(mapComponent, /map-radar-sweep/);
  assert.match(globalStyles, /prefers-reduced-motion:\s*reduce/);
  assert.equal(packageConfig.scripts["data:sync"], "npm run data:territory");
  assert.equal(packageConfig.scripts["data:epidemiology"], "node scripts/sync-epidemiology.mjs");

  for (const layerId of [
    "neighborhood-health-fill",
    "neighborhood-borders",
    "neighborhood-labels",
    "neighborhood-selected-fill",
    "neighborhood-selected-line",
    "sensor-halo",
    "sensor-markers",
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
  assert.doesNotMatch(territorialCode, /manager-ai|submitChat|chatMessages|Linha do tempo/i);

  await access(new URL("../public/og-recife.png", import.meta.url));
  await access(new URL("../public/tyde-logo.png", import.meta.url));
});
