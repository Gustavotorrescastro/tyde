"use client";
import { recordLocalResult, startAction } from "../../../lib/analytics/client";

import { ArrowUpRight, CalendarDays, ClipboardList, FilePlus2, MapPin, Plus, Save, X } from "lucide-react";
import { useMemo, useState } from "react";
import {
  addActionEvidence, changeTerritorialActionStatus, createTerritorialAction, editTerritorialAction,
  findActionNeighborhoods, readTerritorialActions, type ActionDistrict, type ActionNeighborhood,
  type TerritorialAction, type TerritorialActionInput, type TerritorialActionStatus,
} from "../../../lib/territorial-actions";

const STORAGE_KEY = "tyde-v2-territorial-actions";
const STATUS_LABELS: Record<TerritorialActionStatus, string> = {
  registered: "Registrada", in_progress: "Em andamento", completed: "Concluída", cancelled: "Cancelada",
};

type Props = {
  districts: ActionDistrict[];
  neighborhoods: ActionNeighborhood[];
  scopeDistrictCode: string | null;
  initialNeighborhoodCode?: string | null;
  onChanged?: (message: string, districtCode: string) => void;
  onClose: () => void;
};

function emptyDraft(districtCode: string, neighborhoodCode: string | null): TerritorialActionInput {
  return { districtCode, neighborhoodCode, type: "intervention", title: "", description: "", location: "", responsible: "", dueDate: "" };
}

function formatDay(value: string) {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("pt-BR");
}

function formatMoment(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

export function TerritorialActionsPanel({ districts, neighborhoods, scopeDistrictCode, initialNeighborhoodCode = null, onChanged, onClose }: Props) {
  const [actions, setActions] = useState<TerritorialAction[]>(() => typeof window === "undefined" ? [] : readTerritorialActions(window.localStorage.getItem(STORAGE_KEY)));
  const [draft, setDraft] = useState<TerritorialActionInput | null>(null);
  const [territoryType, setTerritoryType] = useState<"district" | "neighborhood">("district");
  const [neighborhoodQuery, setNeighborhoodQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "open" | "closed">("all");
  const [error, setError] = useState<string | null>(null);
  const [evidenceFor, setEvidenceFor] = useState<string | null>(null);
  const [evidenceTitle, setEvidenceTitle] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const [statusDrafts, setStatusDrafts] = useState<Record<string, TerritorialActionStatus>>({});
  const [statusNotes, setStatusNotes] = useState<Record<string, string>>({});

  const sortedActions = useMemo(() => [...actions]
    .sort((a, b) => Number(["completed", "cancelled"].includes(a.status)) - Number(["completed", "cancelled"].includes(b.status))
      || a.dueDate.localeCompare(b.dueDate) || b.updatedAt.localeCompare(a.updatedAt)), [actions]);
  const openCount = sortedActions.filter((action) => action.status === "registered" || action.status === "in_progress").length;
  const visibleActions = sortedActions.filter((action) => filter === "all" || (filter === "open" ? ["registered", "in_progress"].includes(action.status) : ["completed", "cancelled"].includes(action.status)));
  const neighborhoodName = new Map(neighborhoods.map((item) => [item.code, item.name]));
  const districtName = new Map(districts.map((item) => [item.code, item.name]));
  const scopedDistrict = districts.find((item) => item.code === scopeDistrictCode);
  const pickerScopeCode = editingId ? null : scopeDistrictCode;
  const matchingNeighborhoods = useMemo(() => findActionNeighborhoods(neighborhoods, districts, pickerScopeCode, neighborhoodQuery), [neighborhoods, districts, pickerScopeCode, neighborhoodQuery]);

  function newDraft() {
    const selectedNeighborhood = initialNeighborhoodCode ? neighborhoods.find((item) => item.code === initialNeighborhoodCode) : null;
    const homeDistrict = selectedNeighborhood ? districts.find((item) => item.neighborhoodCodes.includes(selectedNeighborhood.code)) : null;
    setTerritoryType(selectedNeighborhood ? "neighborhood" : "district");
    setNeighborhoodQuery(selectedNeighborhood?.name ?? "");
    setEditingId(null);
    setDraft(emptyDraft(homeDistrict?.code ?? scopeDistrictCode ?? "", selectedNeighborhood?.code ?? null));
    setError(null);
  }

  function editDraft(action: TerritorialAction) {
    setEditingId(action.id);
    setTerritoryType(action.neighborhoodCode ? "neighborhood" : "district");
    setNeighborhoodQuery(action.neighborhoodCode ? neighborhoodName.get(action.neighborhoodCode) ?? "" : "");
    setDraft({ districtCode: action.districtCode, neighborhoodCode: action.neighborhoodCode, type: action.type, title: action.title, description: action.description, location: action.location, responsible: action.responsible, dueDate: action.dueDate });
    setError(null);
  }

  function persist(next: TerritorialAction[], message: string, districtCode: string, operation: string, status: string, level: string) {
    const extra = { resource_kind: "action", territory_level: level };
    const actionId = startAction("territorial_actions", operation, "browser_local", extra);
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); }
    catch { recordLocalResult(actionId, "territorial_actions", "action", operation, false, { status_category: status, territory_level: level }); setError("Não foi possível salvar neste navegador. Verifique o armazenamento local."); return false; }
    recordLocalResult(actionId, "territorial_actions", "action", operation, true, { status_category: status, territory_level: level });
    setActions(next);
    setError(null);
    onChanged?.(message, districtCode);
    return true;
  }

  function saveDraft() {
    if (!draft) return;
    const selectedDistrict = districts.find((item) => item.code === draft.districtCode);
    if (territoryType === "district" && !selectedDistrict) { setError("Selecione um distrito sanitário."); return; }
    const selectedNeighborhood = neighborhoods.find((item) => item.code === draft.neighborhoodCode);
    const homeDistrict = selectedNeighborhood ? districts.find((item) => item.neighborhoodCodes.includes(selectedNeighborhood.code)) : null;
    if (territoryType === "neighborhood" && (!selectedNeighborhood || !homeDistrict || (pickerScopeCode && homeDistrict.code !== pickerScopeCode))) {
      setError("Selecione um bairro da lista exibida."); return;
    }
    const input = territoryType === "district"
      ? { ...draft, districtCode: selectedDistrict!.code, neighborhoodCode: null }
      : { ...draft, districtCode: homeDistrict!.code, neighborhoodCode: selectedNeighborhood!.code };
    try {
      const existing = actions.find((action) => action.id === editingId);
      const action = existing ? editTerritorialAction(existing, input) : createTerritorialAction(input);
      const next = existing ? actions.map((item) => item.id === existing.id ? action : item) : [action, ...actions];
      const saved = persist(next, existing ? `Ação atualizada: ${action.title}.` : `Ação registrada: ${action.title}.`, action.districtCode, existing ? "update" : "create", action.status, action.neighborhoodCode ? "neighborhood" : "district");
      if (saved) {
        setDraft(null);
        setEditingId(null);
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível salvar a ação."); }
  }

  function addEvidence(action: TerritorialAction) {
    try {
      const updated = addActionEvidence(action, evidenceTitle, evidenceUrl);
      const saved = persist(actions.map((item) => item.id === action.id ? updated : item), `Evidência adicionada à ação: ${action.title}.`, action.districtCode, "add_evidence", action.status, action.neighborhoodCode ? "neighborhood" : "district");
      if (saved) {
        setEvidenceFor(null);
        setEvidenceTitle("");
        setEvidenceUrl("");
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível registrar a evidência."); }
  }

  function saveStatus(action: TerritorialAction) {
    try {
      const status = statusDrafts[action.id] ?? action.status;
      const updated = changeTerritorialActionStatus(action, status, statusNotes[action.id] ?? "");
      if (updated === action) { setError("Escolha um status diferente para atualizar."); return; }
      const saved = persist(actions.map((item) => item.id === action.id ? updated : item), `Ação ${action.title}: ${STATUS_LABELS[status].toLowerCase()}.`, action.districtCode, "status_update", updated.status, action.neighborhoodCode ? "neighborhood" : "district");
      if (saved) {
        setStatusNotes((current) => ({ ...current, [action.id]: "" }));
        setStatusDrafts((current) => ({ ...current, [action.id]: status }));
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível alterar o status."); }
  }

  return <aside className="v2-territorial-actions-panel" aria-label="Ações territoriais do Recife" data-testid="v2-territorial-actions-panel">
    <header><div className="v2-panel-heading"><span><ClipboardList size={18} /></span><div><small>Gestão territorial · {scopedDistrict?.name ?? "Recife completo"}</small><h2>Ações e intervenções</h2></div></div><button type="button" onClick={onClose} aria-label="Fechar ações"><X size={18} /></button></header>
    <div className="v2-actions-overview"><div><strong>{sortedActions.length}</strong><span>registros locais</span></div><div><strong>{openCount}</strong><span>em aberto</span></div><button type="button" onClick={newDraft}><Plus size={14} /> Nova ação</button></div>
    <p className="v2-actions-note">Registros de trabalho criados neste navegador. As ocorrências oficiais da Defesa Civil são exibidas separadamente na investigação do distrito.</p>
    {error ? <p className="v2-actions-error" role="alert">{error}</p> : null}
    {draft ? <section className="v2-actions-form" aria-label={editingId ? "Editar ação" : "Nova ação"}>
      <div className="v2-actions-form-heading"><strong>{editingId ? "Editar registro" : "Registrar ocorrência ou intervenção"}</strong><button type="button" onClick={() => { setDraft(null); setEditingId(null); setError(null); }} aria-label="Cancelar edição"><X size={15} /></button></div>
      <div className="v2-actions-fields">
        <label className="wide">Título<input value={draft.title} maxLength={120} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="Ex.: vistoriar ponto de alagamento" /></label>
        <label>Tipo<select value={draft.type} onChange={(event) => setDraft({ ...draft, type: event.target.value as TerritorialActionInput["type"] })}><option value="intervention">Intervenção</option><option value="occurrence">Ocorrência</option></select></label>
        <div className="v2-action-territory-field"><span>Território da ação</span><div className="v2-action-territory-choice" role="group" aria-label="Tipo de território da ação"><button type="button" className={territoryType === "district" ? "active" : ""} aria-pressed={territoryType === "district"} onClick={() => { setTerritoryType("district"); setDraft({ ...draft, districtCode: scopeDistrictCode ?? "", neighborhoodCode: null }); setNeighborhoodQuery(""); }}>Distrito</button><button type="button" className={territoryType === "neighborhood" ? "active" : ""} aria-pressed={territoryType === "neighborhood"} onClick={() => { setTerritoryType("neighborhood"); setDraft({ ...draft, districtCode: "", neighborhoodCode: null }); setNeighborhoodQuery(""); }}>Bairro</button></div></div>
        {territoryType === "district" ? <label className="wide">Distrito Sanitário<select value={draft.districtCode} onChange={(event) => setDraft({ ...draft, districtCode: event.target.value, neighborhoodCode: null })}><option value="">Selecione um distrito</option>{districts.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}</select></label> : <div className="v2-action-neighborhood-picker wide"><label>Pesquisar bairro<input type="search" value={neighborhoodQuery} onChange={(event) => { setNeighborhoodQuery(event.target.value); setDraft({ ...draft, neighborhoodCode: null, districtCode: "" }); }} placeholder="Digite o nome do bairro" aria-label="Pesquisar bairro" /></label><small>{scopedDistrict && !editingId ? `Bairros de ${scopedDistrict.name}` : "Todos os bairros do Recife"} · {matchingNeighborhoods.length} resultados</small><div className="v2-action-neighborhood-results" role="listbox" aria-label="Bairros disponíveis">{matchingNeighborhoods.map((item) => <button type="button" role="option" aria-selected={draft.neighborhoodCode === item.code} key={item.code} className={draft.neighborhoodCode === item.code ? "active" : ""} onClick={() => { const home = districts.find((district) => district.neighborhoodCodes.includes(item.code)); setDraft({ ...draft, districtCode: home?.code ?? "", neighborhoodCode: item.code }); setNeighborhoodQuery(item.name); }}>{item.name}</button>)}{!matchingNeighborhoods.length ? <p>Nenhum bairro encontrado.</p> : null}</div>{draft.neighborhoodCode ? <strong>Selecionado: {neighborhoodName.get(draft.neighborhoodCode)}</strong> : null}</div>}
        <label className="wide">Local de referência<input value={draft.location} maxLength={180} onChange={(event) => setDraft({ ...draft, location: event.target.value })} placeholder="Rua, equipamento ou ponto de referência" /></label>
        <label>Responsável<input value={draft.responsible} maxLength={120} onChange={(event) => setDraft({ ...draft, responsible: event.target.value })} placeholder="Equipe ou pessoa" /></label>
        <label>Prazo<input type="date" value={draft.dueDate} onChange={(event) => setDraft({ ...draft, dueDate: event.target.value })} /></label>
        <label className="wide">Descrição<textarea value={draft.description} maxLength={1000} rows={2} onChange={(event) => setDraft({ ...draft, description: event.target.value })} placeholder="O que precisa ser feito ou verificado" /></label>
      </div>
      <button type="button" className="v2-actions-primary" onClick={saveDraft}><Save size={14} /> {editingId ? "Salvar alterações" : "Registrar ação"}</button>
    </section> : null}
    <div className="v2-actions-filter"><strong>Acompanhamento</strong><label>Mostrar <select value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)}><option value="all">Todas</option><option value="open">Em aberto</option><option value="closed">Concluídas ou canceladas</option></select></label></div>
    <div className="v2-actions-list">{visibleActions.length ? visibleActions.map((action) => <article key={action.id} className="v2-action-card" data-testid={`v2-action-${action.id}`}>
      <div className="v2-action-card-head"><span className={`v2-action-status ${action.status}`}>{STATUS_LABELS[action.status]}</span><small>{action.type === "occurrence" ? "Ocorrência local" : "Intervenção"}</small><button type="button" onClick={() => editDraft(action)}>Editar</button></div>
      <h3>{action.title}</h3><p>{action.description || "Sem descrição adicional."}</p>
      <div className="v2-action-meta"><span><MapPin size={12} /> {districtName.get(action.districtCode) ?? "Distrito não identificado"}{action.neighborhoodCode ? ` · ${neighborhoodName.get(action.neighborhoodCode) ?? "Bairro não identificado"}` : ""} · {action.location}</span><span><CalendarDays size={12} /> Prazo {formatDay(action.dueDate)} · {action.responsible}</span></div>
      <div className="v2-action-evidence"><strong>Evidências ({action.evidence.length})</strong>{action.evidence.length ? <ul>{action.evidence.map((item) => <li key={item.id}><a href={item.url} target="_blank" rel="noopener noreferrer">{item.title} <ArrowUpRight size={11} /></a><small>{formatMoment(item.addedAt)}</small></li>)}</ul> : <p>Nenhum link de evidência registrado.</p>}
        {evidenceFor === action.id ? <div className="v2-evidence-form"><input value={evidenceTitle} onChange={(event) => setEvidenceTitle(event.target.value)} placeholder="Descrição da evidência" aria-label="Descrição da evidência" /><input type="url" value={evidenceUrl} onChange={(event) => setEvidenceUrl(event.target.value)} placeholder="https://..." aria-label="Link da evidência" /><button type="button" onClick={() => addEvidence(action)}>Salvar evidência</button><button type="button" onClick={() => setEvidenceFor(null)}>Cancelar</button></div> : <button type="button" className="v2-action-text-button" onClick={() => { setEvidenceFor(action.id); setEvidenceTitle(""); setEvidenceUrl(""); setError(null); }}><FilePlus2 size={13} /> Adicionar evidência</button>}
      </div>
      <div className="v2-action-update"><label>Status<select value={statusDrafts[action.id] ?? action.status} onChange={(event) => setStatusDrafts((current) => ({ ...current, [action.id]: event.target.value as TerritorialActionStatus }))}>{Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>Nota da atualização<input value={statusNotes[action.id] ?? ""} onChange={(event) => setStatusNotes((current) => ({ ...current, [action.id]: event.target.value }))} placeholder="Resultado ou motivo" /></label><button type="button" onClick={() => saveStatus(action)}>Atualizar</button></div>
      <details className="v2-action-history"><summary>Histórico ({action.history.length})</summary><ol>{[...action.history].reverse().map((event, index) => <li key={`${event.at}-${index}`}><time>{formatMoment(event.at)}</time> · {STATUS_LABELS[event.status]}{event.note ? ` · ${event.note}` : ""}</li>)}</ol></details>
    </article>) : <p className="v2-actions-empty">{sortedActions.length ? "Nenhuma ação neste filtro." : "Ainda não há ações registradas neste navegador."}</p>}</div>
    <footer>Salvo somente neste navegador. Os links informados pela equipe não são validados automaticamente pela Tyde.</footer>
  </aside>;
}

export default TerritorialActionsPanel;
