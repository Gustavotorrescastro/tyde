import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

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

test("renderiza o painel enxuto com dados epidemiologicos reais", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>Tyde Comando — Vigilância epidemiológica de Pernambuco<\/title>/i);
  assert.match(html, /Dados reais/i);
  assert.match(html, /Casos prováveis/i);
  assert.match(html, /Prioridades/i);
  assert.match(html, /Traçar rota/i);
  assert.match(html, /Fonte e metodologia/i);
  assert.doesNotMatch(html, /Cenário demonstrativo|dados simulados|Reportar um risco|codex-preview/i);
});

test("mantem mapa navegavel, roteamento e fontes verificaveis", async () => {
  const [page, mapComponent, packageJson, epidemiology, geography] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/InteractiveMap.tsx", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
    readFile(new URL("../app/epidemiology.json", import.meta.url), "utf8"),
    readFile(new URL("../app/pernambuco-municipios.json", import.meta.url), "utf8"),
  ]);

  const data = JSON.parse(epidemiology);
  const map = JSON.parse(geography);
  assert.equal(data.meta.municipalityCount, 185);
  assert.equal(data.meta.failedRequests, 0);
  assert.equal(data.municipalities.length, 185);
  assert.equal(data.stateTotals.dengue.probable, 16775);
  assert.equal(data.stateTotals.chikungunya.probable, 2327);
  assert.equal(map.features.length, 185);
  assert.match(data.meta.sources.municipalityAlerts.name, /InfoDengue/);
  assert.match(data.meta.sources.stateTotals.name, /CIEVS/);
  assert.match(mapComponent, /maplibre-gl/);
  assert.match(mapComponent, /router\.project-osrm\.org/);
  assert.match(mapComponent, /navigator\.geolocation/);
  assert.match(mapComponent, /municipality-fill/);
  assert.doesNotMatch(page, /territory-marker|marker-critical|dados simulados/i);
  assert.match(packageJson, /maplibre-gl/);
  await access(new URL("../public/og.png", import.meta.url));
});
