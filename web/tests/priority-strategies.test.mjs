import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { buildPriorityRanking } from "../lib/priority-ranking.js";
import { buildPriorityStrategyRanking } from "../lib/priority-strategies.js";

const context = JSON.parse(await readFile(new URL("../app/neighborhood-context.json", import.meta.url), "utf8"));
const geography = JSON.parse(await readFile(new URL("../app/recife-neighborhoods-map.json", import.meta.url), "utf8"));
const defaultRanking = buildPriorityRanking(context.neighborhoods);
const areaByCode = new Map(geography.features.map((item) => [item.properties.code, item.properties.areaKm2]));

test("preserva o índice Tyde como perspectiva padrão", () => {
  const ranking = buildPriorityStrategyRanking(defaultRanking, areaByCode, "default");
  assert.deepEqual(ranking.map((item) => item.code), defaultRanking.map((item) => item.code));
  assert.deepEqual(ranking.map((item) => item.priorityScore), defaultRanking.map((item) => item.priorityScore));
  assert.ok(ranking.every((item) => item.strategy === "default"));
});

test("permite ordenar por população, área e densidade sem alterar a base", () => {
  const originalCodes = defaultRanking.map((item) => item.code);
  const byPopulation = buildPriorityStrategyRanking(defaultRanking, areaByCode, "population");
  const byArea = buildPriorityStrategyRanking(defaultRanking, areaByCode, "area");
  const byDensity = buildPriorityStrategyRanking(defaultRanking, areaByCode, "density");

  assert.ok(byPopulation.every((item, index) => index === 0 || byPopulation[index - 1].population2022 >= item.population2022));
  assert.ok(byArea.every((item, index) => index === 0 || byArea[index - 1].areaKm2 >= item.areaKm2));
  assert.ok(byDensity.every((item, index) => index === 0 || byDensity[index - 1].populationDensity >= item.populationDensity));
  assert.deepEqual(defaultRanking.map((item) => item.code), originalCodes, "a ordenação padrão não deve sofrer mutação");

  for (const ranking of [byPopulation, byArea, byDensity]) {
    assert.deepEqual(ranking.map((item) => item.position), Array.from({ length: ranking.length }, (_, index) => index + 1));
    assert.ok(ranking.every((item) => item.priorityScore >= 0 && item.priorityScore <= 100));
  }
});

test("rejeita uma perspectiva desconhecida", () => {
  assert.throws(() => buildPriorityStrategyRanking(defaultRanking, areaByCode, "unknown"), /Unknown priority strategy/);
});
