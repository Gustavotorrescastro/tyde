import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const [context, geography, tide] = await Promise.all([
  readFile(new URL("../app/neighborhood-context.json", import.meta.url), "utf8").then(JSON.parse),
  readFile(new URL("../app/recife-neighborhoods.json", import.meta.url), "utf8").then(JSON.parse),
  readFile(new URL("../app/tide-2026.json", import.meta.url), "utf8").then(JSON.parse),
]);

test("padroniza os quatro indicadores para exatamente os 94 bairros oficiais", () => {
  assert.equal(context.metadata.neighborhoodCount, 94);
  assert.equal(context.neighborhoods.length, 94);
  assert.deepEqual(
    new Set(context.neighborhoods.map((item) => item.code)),
    new Set(geography.features.map((item) => item.properties.code)),
  );

  for (const neighborhood of context.neighborhoods) {
    assert.ok(neighborhood.population2022 > 0, `${neighborhood.name}: população ausente`);
    assert.ok(Number.isFinite(neighborhood.sanitation.index), `${neighborhood.name}: índice de saneamento ausente`);
    assert.ok(neighborhood.sanitation.index >= 0 && neighborhood.sanitation.index <= 100);
    assert.ok(Number.isFinite(neighborhood.sanitation.waterCoveragePercent));
    assert.ok(Number.isFinite(neighborhood.sanitation.sewerCoveragePercent));
    assert.ok(Number.isFinite(neighborhood.sanitation.wasteCollectionPercent));
    assert.equal(neighborhood.sanitation.granularity, "NEIGHBORHOOD");
    assert.equal(neighborhood.sanitation.status, "CACHED");

    assert.ok(Number.isFinite(neighborhood.rainfall.rainfall24hMm), `${neighborhood.name}: chuva ausente`);
    assert.ok(neighborhood.rainfall.rainfall24hMm >= 0);
    assert.equal(neighborhood.rainfall.status, "SNAPSHOT");
    assert.equal(neighborhood.rainfall.granularity, "NEIGHBORHOOD_INTERPOLATION");
    assert.ok(neighborhood.rainfall.stationsUsed.length >= 1);
    assert.ok(Date.parse(neighborhood.rainfall.oldestObservedAt) <= Date.parse(neighborhood.rainfall.observedAt));

    assert.ok(Number.isInteger(neighborhood.epidemiology.totalRecords));
    assert.ok(neighborhood.epidemiology.totalRecords >= 0);
    assert.equal(neighborhood.epidemiology.granularity, "NEIGHBORHOOD");
    assert.deepEqual(Object.keys(neighborhood.epidemiology.byYear), ["2021", "2022", "2023", "2024", "2025"]);
    assert.equal(neighborhood.epidemiology.availability["2021"].zika, false);
  }
});

test("Boa Viagem recebe contexto observável e nenhuma classificação de doença", () => {
  const boaViagem = context.neighborhoods.find((item) => item.name === "Boa Viagem");
  assert.ok(boaViagem);
  assert.ok(boaViagem.population2022 > 100_000);
  assert.ok(boaViagem.sanitation.index > 90);
  assert.ok(Number.isFinite(boaViagem.rainfall.rainfall24hMm));
  assert.ok(boaViagem.epidemiology.totalRecords > 0);
  assert.doesNotMatch(JSON.stringify(boaViagem), /leptospirose|disease|risk|severity/i);
});

test("exclui o recurso de Zika 2021 cujo agravo publicado é incompatível", () => {
  const resource = context.metadata.sources.epidemiology.resources.find(
    (item) => item.year === 2021 && item.disease === "zika",
  );
  assert.ok(resource);
  assert.equal(resource.status, "EXCLUDED_AGRAVO_MISMATCH");
  assert.equal(resource.acceptedRecords, 0);
  assert.equal(resource.excludedRecords, resource.sourceRecords);
  assert.deepEqual(resource.observedAgravoCodes, ["A92.0"]);
  assert.match(context.metadata.sources.epidemiology.dataGaps.join(" "), /ID_AGRAVO.*A92\.0/i);
});

test("usa aliases territoriais explícitos e mantém nomes ambíguos fora da agregação", () => {
  assert.equal(context.metadata.explicitNeighborhoodAliases["CAMPO GRANE"], "CAMPO GRANDE");
  assert.equal(context.metadata.explicitNeighborhoodAliases["VASCO"], "VASCO DA GAMA");
  assert.ok(context.metadata.unmatchedEpidemiologyNames.includes("BREJ"));
  assert.ok(context.metadata.unmatchedEpidemiologyNames.includes("VA"));
  assert.ok(!context.metadata.unmatchedEpidemiologyNames.includes("CAMPO GRANE"));
});

test("mantém a maré como referência única do Porto do Recife", () => {
  assert.equal(tide.metadata.station, "Porto do Recife");
  assert.equal(tide.metadata.year, 2026);
  assert.equal(tide.metadata.referenceDatum, "Nível de redução da Carta Náutica 902");
  assert.ok(tide.events.length >= 1_350 && tide.events.length <= 1_500);

  const july12 = tide.events.filter((event) => event.time.startsWith("2026-07-12"));
  assert.deepEqual(july12, [
    { time: "2026-07-12T01:47-03:00", heightMeters: 2.15 },
    { time: "2026-07-12T08:12-03:00", heightMeters: 0.33 },
    { time: "2026-07-12T14:27-03:00", heightMeters: 2.17 },
    { time: "2026-07-12T20:36-03:00", heightMeters: 0.45 },
  ]);
});
