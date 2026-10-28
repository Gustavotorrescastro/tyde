import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { aggregateCivilDefenseCsv, classifyCivilDefenseRecord } from "../lib/civil-defense-occurrences.js";

const neighborhoods = [
  { code: "1", name: "Alto José do Pinho" },
  { code: "2", name: "Boa Viagem" },
];

test("agrega apenas bairro, ano e categoria, sem publicar dados de endereço", () => {
  const csv = [
    "Bairro;Ocorrencia;Data;Endereco",
    'Alto Jos do Pinho;"Alagamento; via pública";15/06/2024;Rua Particular 10',
    "Boa Viagem;Deslizamento;2024-08-01;Rua Particular 20",
    "Bairro desconhecido;Alagamento;02/09/2024;Rua Particular 30",
  ].join("\r\n");
  const result = aggregateCivilDefenseCsv(csv, 2024, neighborhoods);
  assert.equal(result.matchedRecords, 2);
  assert.equal(result.unmatchedRecords, 1);
  assert.equal(result.lastRecordDate, "2024-08-01");
  assert.deepEqual(result.records, [
    { code: "1", total: 1, categories: { "Alagamento e inundação": 1 } },
    { code: "2", total: 1, categories: { "Encosta e deslizamento": 1 } },
  ]);
  assert.doesNotMatch(JSON.stringify(result), /Rua Particular/);
});

test("lê CSV separado por vírgulas e aspas escapadas", () => {
  const csv = 'Bairro,Ocorrencia,Data\nBoa Viagem,"Árvore, queda de ""galho""",2023-04-12';
  const result = aggregateCivilDefenseCsv(csv, 2023, neighborhoods);
  assert.equal(result.records[0].categories.Árvores, 1);
});

test("rejeita arquivo com esquema diferente e mantém tipos como classificação exploratória", () => {
  assert.throws(() => aggregateCivilDefenseCsv("Bairro;Data\nBoa Viagem;2024-01-01", 2024, neighborhoods), /OCORRENCIA/);
  assert.throws(() => aggregateCivilDefenseCsv("Bairro;Ocorrencia;Data\nBoa Viagem;Alagamento;2023-01-01", 2024, neighborhoods), /não contém atendimentos de 2024/);
  assert.equal(classifyCivilDefenseRecord("demanda não classificada"), "Outros atendimentos");
});

test("cópias agregadas oficiais permitem investigar os dois anos sem a fonte online", () => {
  for (const year of [2023, 2024]) {
    const snapshot = JSON.parse(readFileSync(new URL(`../data/civil-defense-${year}.json`, import.meta.url), "utf8"));
    assert.equal(snapshot.year, year);
    assert.ok(snapshot.matchedRecords > 0);
    assert.ok(snapshot.records.length > 0);
    assert.equal(snapshot.records.reduce((total, record) => total + record.total, 0), snapshot.matchedRecords);
    assert.ok(snapshot.records.every((record) => Object.values(record.categories).reduce((total, count) => total + count, 0) === record.total));
    assert.ok(snapshot.source.name.startsWith("Cópia agregada"));
    assert.ok(snapshot.records.every((record) => Object.keys(record).sort().join(",") === "categories,code,total"));
  }
});
