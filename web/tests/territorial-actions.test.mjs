import assert from "node:assert/strict";
import test from "node:test";
import {
  addActionEvidence, changeTerritorialActionStatus, createTerritorialAction,
  editTerritorialAction, findActionNeighborhoods, readTerritorialActions,
} from "../lib/territorial-actions.ts";

const input = {
  districtCode: "DS-8",
  neighborhoodCode: "18",
  type: "intervention",
  title: " Vistoriar drenagem ",
  description: "Conferir o ponto após chuva",
  location: "Rua de referência",
  responsible: "Equipe territorial",
  dueDate: "2026-11-15",
};

test("registra ação territorial e preserva histórico ao editar", () => {
  const created = createTerritorialAction(input, "2026-10-26T12:00:00.000Z", "action-1");
  assert.equal(created.title, "Vistoriar drenagem");
  assert.equal(created.status, "registered");
  assert.equal(created.districtCode, "DS-8");
  const edited = editTerritorialAction(created, { ...input, responsible: "Defesa Civil" }, "2026-10-27T12:00:00.000Z");
  assert.equal(edited.responsible, "Defesa Civil");
  assert.equal(edited.history.length, 2);
  assert.equal(readTerritorialActions(JSON.stringify([edited]))[0].id, "action-1");
});

test("exige localização, prazo válido e evidência antes da conclusão", () => {
  assert.throws(() => createTerritorialAction({ ...input, location: "" }), /localização/);
  assert.throws(() => createTerritorialAction({ ...input, dueDate: "2026-02-30" }), /prazo válido/);
  const action = createTerritorialAction(input, "2026-10-26T12:00:00.000Z", "action-2");
  assert.throws(() => changeTerritorialActionStatus(action, "completed", "feito"), /evidência/);
  assert.throws(() => addActionEvidence(action, "Foto", "javascript:alert(1)"), /http ou https/);
  const withEvidence = addActionEvidence(action, "Relatório da vistoria", "https://example.org/relatorio", "2026-10-27T12:00:00.000Z", "evidence-1");
  const completed = changeTerritorialActionStatus(withEvidence, "completed", "Vistoria realizada", "2026-10-28T12:00:00.000Z");
  assert.equal(completed.status, "completed");
  assert.equal(completed.evidence.length, 1);
  assert.equal(completed.history.length, 3);
});

test("cancelamento requer motivo e registros inválidos não quebram leitura local", () => {
  const action = createTerritorialAction(input, "2026-10-26T12:00:00.000Z", "action-3");
  assert.throws(() => changeTerritorialActionStatus(action, "cancelled", ""), /motivo/);
  assert.equal(changeTerritorialActionStatus(action, "cancelled", "Demanda duplicada").history.at(-1)?.note, "Demanda duplicada");
  assert.deepEqual(readTerritorialActions("{inválido"), []);
  assert.deepEqual(readTerritorialActions(JSON.stringify([{ id: "incompleto" }])), []);
});

test("busca todos os bairros na visão geral e restringe ao distrito destacado", () => {
  const districts = [
    { code: "DS-1", name: "Distrito I", neighborhoodCodes: ["1", "2"] },
    { code: "DS-2", name: "Distrito II", neighborhoodCodes: ["3"] },
  ];
  const neighborhoods = [
    { code: "1", name: "São José" },
    { code: "2", name: "Boa Vista" },
    { code: "3", name: "São Brás" },
  ];
  assert.equal(findActionNeighborhoods(neighborhoods, districts, null, "").length, 3);
  assert.deepEqual(findActionNeighborhoods(neighborhoods, districts, "DS-1", "").map((item) => item.code), ["2", "1"]);
  assert.deepEqual(findActionNeighborhoods(neighborhoods, districts, null, "sao").map((item) => item.code), ["3", "1"]);
  assert.deepEqual(findActionNeighborhoods(neighborhoods, districts, "DS-1", "sao").map((item) => item.code), ["1"]);
});
