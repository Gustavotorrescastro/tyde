export type TerritorialActionStatus = "registered" | "in_progress" | "completed" | "cancelled";
export type TerritorialActionType = "occurrence" | "intervention";

export type ActionEvidence = { id: string; title: string; url: string; addedAt: string };
export type ActionHistory = { status: TerritorialActionStatus; at: string; note: string };
export type TerritorialAction = {
  id: string;
  districtCode: string;
  neighborhoodCode: string | null;
  type: TerritorialActionType;
  title: string;
  description: string;
  location: string;
  responsible: string;
  dueDate: string;
  status: TerritorialActionStatus;
  evidence: ActionEvidence[];
  history: ActionHistory[];
  createdAt: string;
  updatedAt: string;
};

export type TerritorialActionInput = Pick<TerritorialAction, "districtCode" | "neighborhoodCode" | "type" | "title" | "description" | "location" | "responsible" | "dueDate">;

export type ActionDistrict = { code: string; name: string; neighborhoodCodes: string[] };
export type ActionNeighborhood = { code: string; name: string };

function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
}

export function findActionNeighborhoods(neighborhoods: ActionNeighborhood[], districts: ActionDistrict[], scopeDistrictCode: string | null, query: string) {
  const district = scopeDistrictCode ? districts.find((item) => item.code === scopeDistrictCode) : null;
  const allowedCodes = district ? new Set(district.neighborhoodCodes) : null;
  const term = normalizeSearch(query);
  return neighborhoods.filter((item) => (!allowedCodes || allowedCodes.has(item.code)) && normalizeSearch(item.name).includes(term))
    .sort((left, right) => left.name.localeCompare(right.name, "pt-BR"));
}

const statuses: TerritorialActionStatus[] = ["registered", "in_progress", "completed", "cancelled"];

function cleanInput(input: TerritorialActionInput): TerritorialActionInput {
  const title = input.title.trim();
  const location = input.location.trim();
  const responsible = input.responsible.trim();
  const description = input.description.trim();
  if (!input.districtCode || !title || !location || !responsible || !input.dueDate) {
    throw new Error("Informe título, localização, responsável e prazo.");
  }
  if (input.type !== "occurrence" && input.type !== "intervention") throw new Error("Tipo de registro inválido.");
  const parsedDate = new Date(`${input.dueDate}T12:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dueDate) || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== input.dueDate) {
    throw new Error("Informe um prazo válido.");
  }
  return { ...input, title: title.slice(0, 120), location: location.slice(0, 180), responsible: responsible.slice(0, 120), description: description.slice(0, 1000) };
}

export function createTerritorialAction(input: TerritorialActionInput, now = new Date().toISOString(), id = crypto.randomUUID()): TerritorialAction {
  const cleaned = cleanInput(input);
  return { ...cleaned, id, status: "registered", evidence: [], history: [{ status: "registered", at: now, note: "Registro criado." }], createdAt: now, updatedAt: now };
}

export function editTerritorialAction(action: TerritorialAction, input: TerritorialActionInput, now = new Date().toISOString()): TerritorialAction {
  return { ...action, ...cleanInput(input), updatedAt: now, history: [...action.history, { status: action.status, at: now, note: "Dados da ação atualizados." }] };
}

export function addActionEvidence(action: TerritorialAction, title: string, url: string, now = new Date().toISOString(), id = crypto.randomUUID()): TerritorialAction {
  const label = title.trim();
  if (!label) throw new Error("Descreva a evidência.");
  let address: URL;
  try { address = new URL(url.trim()); }
  catch { throw new Error("Informe um link válido para a evidência."); }
  if (!["http:", "https:"].includes(address.protocol)) throw new Error("O link da evidência deve começar com http ou https.");
  if (url.length > 2048) throw new Error("O link da evidência é muito longo.");
  const evidence = { id, title: label.slice(0, 140), url: address.toString(), addedAt: now };
  return { ...action, evidence: [...action.evidence, evidence], updatedAt: now, history: [...action.history, { status: action.status, at: now, note: `Evidência adicionada: ${evidence.title}` }] };
}

export function changeTerritorialActionStatus(action: TerritorialAction, status: TerritorialActionStatus, note: string, now = new Date().toISOString()): TerritorialAction {
  if (!statuses.includes(status)) throw new Error("Status inválido.");
  if (status === action.status) return action;
  if (status === "completed" && !action.evidence.length) throw new Error("Adicione ao menos uma evidência antes de concluir.");
  const reason = note.trim();
  if (status === "cancelled" && !reason) throw new Error("Informe o motivo do cancelamento.");
  return { ...action, status, updatedAt: now, history: [...action.history, { status, at: now, note: reason.slice(0, 500) }] };
}

export function readTerritorialActions(raw: string | null): TerritorialAction[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is TerritorialAction => typeof item === "object" && item !== null
      && typeof item.id === "string" && typeof item.districtCode === "string"
      && typeof item.title === "string" && typeof item.responsible === "string"
      && typeof item.dueDate === "string" && statuses.includes(item.status)
      && Array.isArray(item.evidence) && Array.isArray(item.history));
  } catch { return []; }
}
