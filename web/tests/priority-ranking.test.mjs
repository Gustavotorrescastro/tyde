import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  PRIORITY_METHOD_VERSION,
  PRIORITY_WEIGHTS,
  RAINFALL_REFERENCE_MM,
  buildPriorityRanking,
  midrankPercentile,
  normalizeRainfallPressure,
} from "../lib/priority-ranking.js";

const context = JSON.parse(
  await readFile(new URL("../app/neighborhood-context.json", import.meta.url), "utf8"),
);

test("gera um ranking operacional completo, único e determinístico", () => {
  const ranking = buildPriorityRanking(context.neighborhoods);
  assert.equal(ranking.length, 94);
  assert.equal(new Set(ranking.map((item) => item.code)).size, 94);
  assert.deepEqual(ranking.map((item) => item.position), Array.from({ length: 94 }, (_, index) => index + 1));

  for (const [index, item] of ranking.entries()) {
    assert.ok(Number.isInteger(item.priorityScore));
    assert.ok(item.priorityScore >= 0 && item.priorityScore <= 100);
    for (const value of Object.values(item.components)) assert.ok(Number.isFinite(value) && value >= 0 && value <= 100);
    const rawScore = item.components.sanitation * PRIORITY_WEIGHTS.sanitation
      + item.components.rainfall * PRIORITY_WEIGHTS.rainfall
      + item.components.epidemiology * PRIORITY_WEIGHTS.epidemiology;
    assert.ok(Math.abs(item.priorityScore - rawScore) <= 0.5);
    if (index > 0) {
      const previous = ranking[index - 1];
      const previousRaw = previous.components.sanitation * PRIORITY_WEIGHTS.sanitation
        + previous.components.rainfall * PRIORITY_WEIGHTS.rainfall
        + previous.components.epidemiology * PRIORITY_WEIGHTS.epidemiology;
      assert.ok(previousRaw >= rawScore, "o ranking deve usar a precisão completa antes do arredondamento visual");
    }
  }

  assert.deepEqual(buildPriorityRanking(context.neighborhoods), ranking);
  assert.equal(ranking.filter((item) => item.level === "top20").length, 19);
  assert.equal(ranking.filter((item) => item.level === "next30").length, 28);
  assert.equal(ranking.filter((item) => item.level === "remaining").length, 47);
});

test("mantém pesos versionados e chuva em escala absoluta", () => {
  assert.equal(PRIORITY_METHOD_VERSION, "1.0.0");
  assert.equal(Object.values(PRIORITY_WEIGHTS).reduce((total, weight) => total + weight, 0), 1);
  assert.equal(RAINFALL_REFERENCE_MM, 50);
  assert.equal(normalizeRainfallPressure(0), 0);
  assert.equal(normalizeRainfallPressure(25), 50);
  assert.equal(normalizeRainfallPressure(50), 100);
  assert.equal(normalizeRainfallPressure(80), 100);
  assert.throws(() => normalizeRainfallPressure(Number.NaN), /finite/i);
});

test("equilibra taxa e volume epidemiológico sem usar doença ou maré", () => {
  const ranking = buildPriorityRanking(context.neighborhoods);
  const recife = ranking.find((item) => item.name === "Recife");
  assert.ok(recife);
  assert.ok(recife.components.epidemiologyRate > recife.components.epidemiologyVolume);
  assert.equal(
    recife.components.epidemiology,
    (recife.components.epidemiologyRate + recife.components.epidemiologyVolume) / 2,
  );
  assert.doesNotMatch(JSON.stringify(ranking), /dengue|chikungunya|zika|leptospirose|disease|tide|maré/i);
});

test("trata empates pelo midrank e rejeita entradas territoriais inválidas", () => {
  assert.ok(Math.abs(midrankPercentile(10, [10, 10, 20, 30]) - (100 / 6)) < 1e-9);
  const duplicate = [context.neighborhoods[0], { ...context.neighborhoods[1], code: context.neighborhoods[0].code }];
  assert.throws(() => buildPriorityRanking(duplicate), /unique/i);
  const incomplete = [{
    ...context.neighborhoods[0],
    rainfall: { ...context.neighborhoods[0].rainfall, rainfall24hMm: Number.NaN },
  }];
  assert.throws(() => buildPriorityRanking(incomplete), /incomplete/i);
  const outOfRange = [{
    ...context.neighborhoods[0],
    sanitation: { ...context.neighborhoods[0].sanitation, index: 101 },
  }];
  assert.throws(() => buildPriorityRanking(outOfRange), /out of range/i);
});

test("maior déficit de saneamento ou mais chuva nunca reduz a prioridade", () => {
  const selected = context.neighborhoods.find((item) => item.name === "Boa Viagem");
  assert.ok(selected);
  const baseline = buildPriorityRanking(context.neighborhoods).find((item) => item.code === selected.code);
  const intensifiedContext = context.neighborhoods.map((item) => item.code === selected.code ? {
    ...item,
    sanitation: { ...item.sanitation, index: item.sanitation.index - 10 },
    rainfall: { ...item.rainfall, rainfall24hMm: item.rainfall.rainfall24hMm + 10 },
  } : item);
  const intensified = buildPriorityRanking(intensifiedContext).find((item) => item.code === selected.code);
  assert.ok(baseline && intensified);
  assert.ok(intensified.priorityScore > baseline.priorityScore);
});
