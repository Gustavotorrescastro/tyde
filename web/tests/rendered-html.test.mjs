import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { access, readFile, stat } from "node:fs/promises";
import { createServer } from "node:net";
import test from "node:test";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const EXPECTED_RECIFE_BBOX = [
  -35.01683583029423,
  -8.155325159397764,
  -34.85755937548369,
  -7.928995066407805,
];

async function availablePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

async function render() {
  const port = await availablePort();
  const worker = spawn(
    process.execPath,
    [fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url)),
      "dev", "--config", "dist/server/wrangler.json", "--port", String(port), "--ip", "127.0.0.1", "--log-level", "error"],
    { cwd: fileURLToPath(new URL("../", import.meta.url)), windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
  );
  let output = "";
  for (const stream of [worker.stdout, worker.stderr]) {
    stream.on("data", (chunk) => { output = `${output}${chunk}`.slice(-3000); });
  }

  try {
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
      if (worker.exitCode !== null || worker.signalCode !== null) {
        throw new Error(`Wrangler exited before serving the page: ${output}`);
      }
      try {
        const response = await fetch(`http://127.0.0.1:${port}/`, {
          headers: { accept: "text/html" },
          signal: AbortSignal.timeout(3000),
        });
        return {
          status: response.status,
          contentType: response.headers.get("content-type"),
          html: await response.text(),
        };
      } catch {
        await setTimeout(250);
      }
    }
    throw new Error(`Wrangler did not start within 30 seconds: ${output}`);
  } finally {
    if (process.platform === "win32" && worker.pid) {
      spawnSync("taskkill", ["/PID", String(worker.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
    } else {
      worker.kill();
    }
  }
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

test("renderiza a V2 operacional sem atribuição sintética de doença", async () => {
  const { status, contentType, html } = await render();
  assert.equal(status, 200);
  assert.match(contentType ?? "", /^text\/html\b/i);
  const visibleText = html.replace(/<!--.*?-->/g, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  assert.match(html, /<title>[^<]*Recife[^<]*<\/title>/i);
  assert.match(html, /Prioridade de atenção/i);
  assert.doesNotMatch(visibleText, /distritos sanitários mapeados/i);
  assert.match(visibleText, /Fila de prioridade 8/i);
  assert.match(html, /Distrito Sanitário/i);
  assert.match(html, /data-testid="v2-view-district"/i);
  assert.match(html, /data-testid="v2-view-neighborhood"/i);
  assert.match(html, /Saneamento/i);
  assert.match(html, /Chuva em 24 h/i);
  assert.match(html, /Maré de referência/i);
  assert.match(html, /Tábua de maré/i);
  assert.match(html, /Histórico epidemiológico/i);
  assert.match(html, /Onde agir primeiro/i);
  assert.match(html, /Por que priorizar/i);
  assert.doesNotMatch(html, /Próximos passos orientativos/i);
  assert.match(html, /Atualizar chuva e testar fontes/i);
  assert.match(html, /Progressão/i);
  assert.match(html, /Metas/i);
  assert.match(visibleText, /Priorizar por Índice Tyde População Área territorial/i);
  assert.match(html, /Índice Tyde/i);
  assert.match(html, /Localizar território/i);
  assert.match(visibleText, /Triagem exploratória entre distritos sanitários/i);
  assert.match(html, /data-testid="tyde-v2"/i);
  assert.doesNotMatch(html, /V1 clássica|data-testid="v2-version-switch"/i);
  assert.match(html, /data-testid="v2-indicator-tide"/i);
  assert.doesNotMatch(html, /Leptospirose|Doenças diarreicas|Semáforos acionados|214 sensores|190 sensores/i);
  assert.doesNotMatch(html, /risco atual de [^<]+/i);
});

test("mantém a malha oficial completa e válida dos 94 bairros", async () => {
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

test("mantém mapa navegável e metodologia territorial explícita", async () => {
  const [page, mapComponent, v2Component, progressPanel, goalsPanel, publicApi, syncScript, communicationPanel, liveMonitor, neighborhoodCommand, tidePanel, globalStyles, packageJson, displayGeometry] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/InteractiveMap.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/v2/TydeV2.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/v2/ProgressPanel.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/v2/GoalsPanel.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/public/neighborhoods/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../scripts/sync-neighborhood-context.mjs", import.meta.url), "utf8"),
    readFile(new URL("../app/components/v2/CommunicationPanel.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/v2/LiveMonitor.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/v2/NeighborhoodCommand.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/v2/TidePanel.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
    readFile(new URL("../app/recife-neighborhoods-map.json", import.meta.url), "utf8"),
  ]);
  const packageConfig = JSON.parse(packageJson);
  const displayCollection = JSON.parse(displayGeometry);

  assert.match(page, /recife-neighborhoods-map\.json/);
  assert.match(page, /neighborhood-context\.json/);
  assert.match(page, /tide-latest\.json/);
  assert.match(page, /coverageBandFor/);
  assert.match(page, /tideAt/);
  assert.match(page, /buildPriorityRanking/);
  assert.match(page, /PriorityRanking/);
  assert.match(page, /TydeV2/);
  assert.match(page, /V2 operacional/);
  assert.match(page, /startResize/);
  assert.match(page, /toggleTheme/);
  assert.match(v2Component, /Atualizar chuva e testar fontes/);
  assert.match(v2Component, /CommunicationPanel/);
  assert.match(communicationPanel, /Comunicação operacional/);
  assert.match(communicationPanel, /localStorage/);
  assert.match(liveMonitor, /Monitor territorial ao vivo/);
  assert.match(v2Component, /Status atualizado em:/);
  assert.match(v2Component, /Índice Tyde \{item\.priorityScore\}\/100/);
  assert.match(v2Component, /data-testid="v2-priority-strategy"/);
  assert.match(v2Component, /api\/public\/\$\{territoryView/);
  assert.match(progressPanel, /selected\.epidemiology\.period\.endYear/);
  assert.match(progressPanel, /não preenche lacunas com valores simulados/i);
  assert.match(goalsPanel, /tyde-v2-neighborhood-goals/);
  assert.match(publicApi, /Somente dados agregados por bairro/);
  assert.match(syncScript, /data-history/);
  assert.doesNotMatch(liveMonitor, />SISTEMA<|>FONTE<|>DADO</);
  assert.match(neighborhoodCommand, /Ctrl F/);
  assert.match(neighborhoodCommand, /onSelect\(firstMatch\.code\)/);
  assert.match(tidePanel, /Próximos eventos oficiais/);
  assert.doesNotMatch(page, /startViewTransition|flushSync/);
  assert.match(mapComponent, /maplibre-gl/);
  assert.match(mapComponent, /coverageColorExpression/);
  assert.match(mapComponent, /sanitationIndex/);
  assert.match(mapComponent, /rainfall24hMm/);
  assert.match(mapComponent, /tideHeightMeters/);
  assert.match(mapComponent, /epidemiologyRecords/);
  assert.match(mapComponent, /map\.once\("style\.load"/);
  assert.match(mapComponent, /Mapa indisponível/);
  assert.match(mapComponent, /Tentar novamente/);
  assert.match(mapComponent, /map-degraded/);
  assert.match(mapComponent, /colorExpressionFor/);
  assert.match(mapComponent, /mode === "tide"/);
  assert.match(mapComponent, /MapLabelMode/);
  assert.match(mapComponent, /Somente ao passar/);
  assert.match(mapComponent, /setLayoutProperty\("basemap"/);
  assert.doesNotMatch(mapComponent, /light-basemap/);
  assert.match(mapComponent, /const recifeBounds/);
  assert.match(mapComponent, /fitBounds\(recifeBounds/);
  assert.match(globalStyles, /\.indicator-legend/);
  assert.match(globalStyles, /\.context-metric-card/);
  assert.match(globalStyles, /\.priority-ranking/);
  assert.match(globalStyles, /\.context-panel-tabs/);
  assert.match(globalStyles, /\.data-gap/);
  assert.match(globalStyles, /data-theme="light"/);
  assert.match(globalStyles, /prefers-reduced-motion:\s*reduce/);
  assert.doesNotMatch(globalStyles, /\.network-app\s*,\s*\.network-app\s+\*/);
  assert.doesNotMatch(globalStyles, /\.network-workspace\s*\{[^}]*transition\s*:/);
  assert.equal(displayCollection.features.length, 94);
  assert.ok(Buffer.byteLength(displayGeometry) < 400_000, "a malha visual deve permanecer leve");
  assert.equal(packageConfig.scripts["data:sync"], "npm run data:territory && npm run data:context && node scripts/sync-civil-defense.mjs && node scripts/sync-tide.mjs");

  for (const layerId of [
    "neighborhood-context-fill",
    "neighborhood-borders",
    "neighborhood-labels",
    "neighborhood-selected-fill",
    "neighborhood-selected-line",
  ]) {
    assert.match(mapComponent, new RegExp(`id:\\s*["']${layerId}["']`));
  }

  const territorialCode = `${page}\n${mapComponent}`;
  assert.doesNotMatch(territorialCode, /hashCode|riskFor|HealthSignal|DiseaseFilter|leptospirosis|sensor-halo|sensor-markers/i);
  assert.doesNotMatch(territorialCode, /pernambuco-municipios\.json|mainlandBounds|Ver Pernambuco/i);
  assert.doesNotMatch(territorialCode, /manager-ai|submitChat|chatMessages|Linha do tempo/i);
  assert.doesNotMatch(globalStyles, /radar-rotate|map-radar-sweep/);

  await access(new URL("../public/og-recife.png", import.meta.url));
  const logoStats = await stat(new URL("../public/tyde-logo.png", import.meta.url));
  assert.ok(logoStats.size < 100_000, "a logo exibida no cabeçalho deve permanecer otimizada");
});
