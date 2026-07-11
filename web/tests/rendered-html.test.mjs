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

test("renderiza o centro de comando epidemiologico de Pernambuco", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>Tyde Comando — Inteligência epidemiológica de Pernambuco<\/title>/i);
  assert.match(html, /Pernambuco em vigilância/i);
  assert.match(html, /Território de Pernambuco/i);
  assert.match(html, /Canais de resposta/i);
  assert.match(html, /Orientação personalizada/i);
  assert.match(html, /Cenário demonstrativo/i);
  assert.doesNotMatch(html, /Reportar um risco|Visão geral|codex-preview|react-loading-skeleton/i);
});

test("usa a malha geografica local e preserva as interacoes operacionais", async () => {
  const [page, layout, packageJson, mapFile] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
    readFile(new URL("../app/pernambuco-municipios.json", import.meta.url), "utf8"),
  ]);

  const geography = JSON.parse(mapFile);
  assert.equal(geography.type, "FeatureCollection");
  assert.equal(geography.features.length, 185);
  assert.match(page, /PernambucoGeometry/);
  assert.match(page, /tel:192/);
  assert.match(page, /navigator\.clipboard/);
  assert.match(page, /dispatchGuidance/);
  assert.match(page, /selectDisease/);
  assert.match(layout, /Tyde Comando/);
  assert.doesNotMatch(page, /localStorage|navigator\.geolocation|_sites-preview|SkeletonPreview/);
  assert.doesNotMatch(packageJson, /react-loading-skeleton/);
  await access(new URL("../public/og.png", import.meta.url));
  await assert.rejects(access(new URL("../app/data.ts", import.meta.url)));
});
