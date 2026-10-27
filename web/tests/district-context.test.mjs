import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { aggregateDistricts } from "../lib/district-context.ts";

const load = (path) => readFile(new URL(path, import.meta.url), "utf8").then(JSON.parse);
const [context, districts, neighborhoods] = await Promise.all([
  load("../app/neighborhood-context.json"),
  load("../app/recife-districts-map.json"),
  load("../app/recife-neighborhoods-map.json"),
]);
const definitions = districts.features.map((feature) => feature.properties);
const areaByCode = new Map(neighborhoods.features.map((feature) => [feature.properties.code, feature.properties.areaKm2]));

test("a malha oficial vincula os 94 bairros uma única vez aos oito distritos", () => {
  assert.equal(definitions.length, 8);
  assert.deepEqual(definitions.map((item) => item.code), ["DS-1", "DS-2", "DS-3", "DS-4", "DS-5", "DS-6", "DS-7", "DS-8"]);
  const codes = definitions.flatMap((item) => item.neighborhoodCodes);
  assert.equal(codes.length, 94);
  assert.equal(new Set(codes).size, 94);
  assert.deepEqual(new Set(codes), new Set(context.neighborhoods.map((item) => item.code)));
  assert.ok(districts.metadata.geometryUrl.includes("dados.recife.pe.gov.br"));
  assert.ok(districts.metadata.membershipUrl.includes("datastore_search"));
});

test("os bairros dos distritos VII e VIII seguem a divisão publicada pela Secretaria de Saúde", () => {
  const nameByCode = new Map(context.neighborhoods.map((item) => [item.code, item.name]));
  const namesOf = (number) => definitions.find((item) => item.code === `DS-${number}`).neighborhoodCodes
    .map((code) => nameByCode.get(code)).sort((left, right) => left.localeCompare(right, "pt-BR"));
  assert.deepEqual(namesOf(7), [
    "Alto José Bonifácio", "Alto José do Pinho", "Brejo da Guabiraba", "Brejo de Beberibe",
    "Córrego do Jenipapo", "Guabiraba", "Macaxeira", "Mangabeira", "Morro da Conceição",
    "Nova Descoberta", "Passarinho", "Pau Ferro", "Vasco da Gama",
  ].sort((left, right) => left.localeCompare(right, "pt-BR")));
  assert.deepEqual(namesOf(8), ["Cohab - Ibura de Cima", "Ibura", "Jordão"]);
  assert.ok(districts.metadata.membershipReconciliationUrl.includes("recife.pe.gov.br"));
});

test("a agregação distrital conserva população, domicílios e registros sem duplicar bairros", () => {
  const result = aggregateDistricts(context, definitions, areaByCode).neighborhoods;
  assert.equal(result.length, 8);
  for (const field of ["population2022"]) {
    assert.equal(result.reduce((sum, item) => sum + item[field], 0), context.neighborhoods.reduce((sum, item) => sum + item[field], 0));
  }
  assert.equal(result.reduce((sum, item) => sum + item.sanitation.households, 0), context.neighborhoods.reduce((sum, item) => sum + item.sanitation.households, 0));
  assert.equal(result.reduce((sum, item) => sum + item.epidemiology.totalRecords, 0), context.neighborhoods.reduce((sum, item) => sum + item.epidemiology.totalRecords, 0));
  for (const district of result) {
    const definition = definitions.find((item) => item.code === district.code);
    const members = context.neighborhoods.filter((item) => definition.neighborhoodCodes.includes(item.code));
    const area = members.reduce((sum, item) => sum + areaByCode.get(item.code), 0);
    const expectedRainfall = members.reduce((sum, item) => sum + item.rainfall.rainfall24hMm * areaByCode.get(item.code), 0) / area;
    assert.ok(Math.abs(district.rainfall.rainfall24hMm - expectedRainfall) <= 0.01, district.name);
    assert.equal(district.sanitation.granularity, "DISTRICT_AGGREGATION");
    assert.equal(district.epidemiology.availability["2021"].zika, false);
  }
});
