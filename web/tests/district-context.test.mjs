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
