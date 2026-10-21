import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { rainfallFromApac } from "../lib/live-rainfall.js";

const geography = JSON.parse(await readFile(new URL("../app/recife-neighborhoods-map.json", import.meta.url), "utf8"));
const now = Date.parse("2026-10-21T18:00:00Z");

function station(name, longitude, latitude, amount, observedAt, city = "2611606") {
  return {
    geometry: { coordinates: [longitude, latitude] },
    properties: {
      nome: name,
      cod_municipio: city,
      horas_24: amount,
      ultima_leitura_data_hora: `${observedAt} ${observedAt.slice(11)}`,
    },
  };
}

test("interpola leituras recentes da APAC para todos os 94 bairros", () => {
  const payload = { features: [
    station("Recife 1", -34.89, -8.06, 5, "2026-10-21 14:00:00"),
    station("Recife 2", -34.91, -8.08, 10, "2026-10-21 14:30:00"),
    station("Recife 3", -34.87, -8.04, 15, "2026-10-21 14:45:00"),
    station("Antiga", -34.9, -8.07, 999, "2026-07-12 06:40:00"),
    station("Atrasada", -34.9, -8.07, 999, "2026-10-21 11:00:00"),
    station("Outra cidade", -34.9, -8.07, 999, "2026-10-21 14:45:00", "2600000"),
  ] };
  const result = rainfallFromApac(payload, geography, now);
  assert.equal(result.stationCount, 3);
  assert.equal(Object.keys(result.rainfalls).length, 94);
  for (const rainfall of Object.values(result.rainfalls)) {
    assert.ok(rainfall.rainfall24hMm >= 5 && rainfall.rainfall24hMm <= 15);
    assert.ok(rainfall.observedAt.startsWith("2026-10-21"));
    assert.ok(!rainfall.stationsUsed.includes("Antiga"));
  }
});

test("rejeita cobertura insuficiente em vez de marcar dado antigo como atual", () => {
  const payload = { features: [
    station("Antiga 1", -34.89, -8.06, 5, "2026-07-12 06:40:00"),
    station("Antiga 2", -34.91, -8.08, 10, "2026-07-12 06:40:00"),
    station("Antiga 3", -34.87, -8.04, 15, "2026-07-12 06:40:00"),
  ] };
  assert.throws(() => rainfallFromApac(payload, geography, now), /recent APAC stations/);
});
