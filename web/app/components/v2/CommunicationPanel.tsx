"use client";

import {
  Building2,
  MapPin,
  Plus,
  RadioTower,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import type { QaEventInput } from "../../../lib/analytics/qa-probe";

type CommunicationView = "locations" | "people";

type RescueLocation = {
  id: string;
  name: string;
  neighborhood: string;
  kind: string;
  status: string;
};

type OperationalContact = {
  id: string;
  name: string;
  role: string;
  channel: string;
  status: string;
};

type CommunicationPanelProps = {
  open: boolean;
  neighborhoods: Array<{ code: string; name: string }>;
  defaultNeighborhood: string;
  onAnalytics?: (event: QaEventInput) => void;
  newActionId?: () => string;
  onClose: () => void;
};

const DEFAULT_LOCATIONS: RescueLocation[] = [
  { id: "location-central", name: "Central de operações", neighborhood: "Santo Amaro", kind: "Coordenação", status: "Disponível" },
  { id: "location-north", name: "Base de apoio Norte", neighborhood: "Casa Amarela", kind: "Equipe de campo", status: "Em prontidão" },
  { id: "location-south", name: "Ponto de apoio Sul", neighborhood: "Imbiribeira", kind: "Apoio logístico", status: "Disponível" },
];

const DEFAULT_CONTACTS: OperationalContact[] = [
  { id: "contact-civil-defense", name: "Plantão Defesa Civil", role: "Coordenação de ocorrências", channel: "Contato não informado", status: "Plantão" },
  { id: "contact-samu", name: "Regulação de resgate", role: "Despacho médico e operacional", channel: "Contato não informado", status: "Disponível" },
  { id: "contact-surveillance", name: "Vigilância Ambiental", role: "Resposta epidemiológica", channel: "Contato não informado", status: "Horário comercial" },
];

const LOCATIONS_KEY = "tyde-v2-rescue-locations";
const CONTACTS_KEY = "tyde-v2-operational-contacts";

function readStoredList<T>(key: string, fallback: T[]) {
  try {
    const value = window.localStorage.getItem(key);
    return value ? JSON.parse(value) as T[] : fallback;
  } catch {
    return fallback;
  }
}

export function CommunicationPanel({ open, neighborhoods, defaultNeighborhood, onAnalytics, newActionId, onClose }: CommunicationPanelProps) {
  const [view, setView] = useState<CommunicationView>("locations");
  const [creating, setCreating] = useState(false);
  const [locations, setLocations] = useState(() => typeof window === "undefined" ? DEFAULT_LOCATIONS : readStoredList(LOCATIONS_KEY, DEFAULT_LOCATIONS));
  const [contacts, setContacts] = useState(() => typeof window === "undefined" ? DEFAULT_CONTACTS : readStoredList(CONTACTS_KEY, DEFAULT_CONTACTS));
  const [locationDraft, setLocationDraft] = useState({ name: "", neighborhood: defaultNeighborhood, kind: "Equipe de campo" });
  const [contactDraft, setContactDraft] = useState({ name: "", role: "", channel: "" });
  const [error, setError] = useState<string | null>(null);

  function changeView(next: CommunicationView) {
    if (next === view) return;
    onAnalytics?.({ event_name: "communication_view_changed", feature_id: "operational_communication", view: next });
    setView(next);
    setCreating(false);
  }

  function saveLocal<T>(key: string, next: T[], update: (items: T[]) => void, resource_kind: "location" | "contact") {
    const action_id = newActionId?.() ?? crypto.randomUUID();
    onAnalytics?.({ event_name: "action_started", action_id, feature_id: "operational_communication", action_type: "create", result_scope: "browser_local" });
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
      update(next);
      setError(null);
      onAnalytics?.({ event_name: "local_record_saved", action_id, feature_id: "operational_communication", resource_kind, operation: "create", result_scope: "browser_local", result: "success" });
      return true;
    } catch {
      setError("Não foi possível salvar o cadastro neste navegador.");
      onAnalytics?.({ event_name: "local_record_save_failed", action_id, feature_id: "operational_communication", resource_kind, operation: "create", result_scope: "browser_local", result: "failure" });
      return false;
    }
  }

  function submitLocation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = locationDraft.name.trim();
    if (!name) return;
    const next = [{
      id: `location-${Date.now()}`,
      name,
      neighborhood: locationDraft.neighborhood,
      kind: locationDraft.kind,
      status: "Disponível",
    }, ...locations];
    if (!saveLocal(LOCATIONS_KEY, next, setLocations, "location")) return;
    setLocationDraft({ name: "", neighborhood: defaultNeighborhood, kind: "Equipe de campo" });
    setCreating(false);
  }

  function submitContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = contactDraft.name.trim();
    if (!name) return;
    const next = [{
      id: `contact-${Date.now()}`,
      name,
      role: contactDraft.role.trim() || "Função não informada",
      channel: contactDraft.channel.trim() || "Contato não informado",
      status: "Disponível",
    }, ...contacts];
    if (!saveLocal(CONTACTS_KEY, next, setContacts, "contact")) return;
    setContactDraft({ name: "", role: "", channel: "" });
    setCreating(false);
  }

  if (!open) return null;

  return (
    <aside className="v2-communication-panel" aria-label="Comunicação operacional" data-testid="v2-communication-panel">
      <header>
        <div className="v2-communication-heading">
          <span className="v2-spatial-icon"><RadioTower size={17} /></span>
          <div><small>Rede operacional</small><h2>Comunicação</h2></div>
        </div>
        <button type="button" onClick={onClose} aria-label="Fechar comunicação"><X size={17} /></button>
      </header>

      <div className="v2-communication-tabs" role="tablist" aria-label="Cadastros de comunicação">
        <button type="button" role="tab" aria-selected={view === "locations"} className={view === "locations" ? "active" : ""} onClick={() => changeView("locations")}>
          <Building2 size={15} /> Locais <b>{locations.length}</b>
        </button>
        <button type="button" role="tab" aria-selected={view === "people"} className={view === "people" ? "active" : ""} onClick={() => changeView("people")}>
          <UsersRound size={15} /> Pessoas <b>{contacts.length}</b>
        </button>
        <button type="button" className="v2-add-entry" onClick={() => setCreating((current) => !current)} aria-expanded={creating}>
          <Plus size={15} /> Cadastrar
        </button>
      </div>
      {error ? <p role="alert">{error}</p> : null}

      {creating && view === "locations" ? (
        <form className="v2-communication-form" onSubmit={submitLocation}>
          <label><span>Nome do local</span><input required value={locationDraft.name} onChange={(event) => setLocationDraft((current) => ({ ...current, name: event.target.value }))} placeholder="Ex.: Base de apoio Oeste" /></label>
          <label><span>Bairro</span><select value={locationDraft.neighborhood} onChange={(event) => setLocationDraft((current) => ({ ...current, neighborhood: event.target.value }))}>{neighborhoods.map((item) => <option key={item.code} value={item.name}>{item.name}</option>)}</select></label>
          <label><span>Finalidade</span><select value={locationDraft.kind} onChange={(event) => setLocationDraft((current) => ({ ...current, kind: event.target.value }))}><option>Equipe de campo</option><option>Apoio logístico</option><option>Coordenação</option><option>Triagem</option></select></label>
          <div><button type="button" onClick={() => setCreating(false)}>Cancelar</button><button type="submit">Salvar local</button></div>
        </form>
      ) : null}

      {creating && view === "people" ? (
        <form className="v2-communication-form" onSubmit={submitContact}>
          <label><span>Nome ou equipe</span><input required value={contactDraft.name} onChange={(event) => setContactDraft((current) => ({ ...current, name: event.target.value }))} placeholder="Ex.: Coordenação de campo" /></label>
          <label><span>Função</span><input value={contactDraft.role} onChange={(event) => setContactDraft((current) => ({ ...current, role: event.target.value }))} placeholder="Ex.: Supervisão de resgate" /></label>
          <label><span>Telefone, rádio ou e-mail</span><input value={contactDraft.channel} onChange={(event) => setContactDraft((current) => ({ ...current, channel: event.target.value }))} placeholder="Canal de contato" /></label>
          <div><button type="button" onClick={() => setCreating(false)}>Cancelar</button><button type="submit">Salvar pessoa</button></div>
        </form>
      ) : null}

      <div className="v2-communication-list" role="tabpanel">
        {view === "locations" ? locations.map((location) => (
          <article key={location.id}>
            <span className="v2-entry-icon"><MapPin size={16} /></span>
            <div><strong>{location.name}</strong><small>{location.kind} · {location.neighborhood}</small></div>
            <em>{location.status}</em>
          </article>
        )) : contacts.map((contact) => (
          <article key={contact.id}>
            <span className="v2-entry-icon"><UserRound size={16} /></span>
            <div><strong>{contact.name}</strong><small>{contact.role}</small><small>{contact.channel}</small></div>
            <em>{contact.status}</em>
          </article>
        ))}
      </div>

      <footer><RadioTower size={14} /><span>Cadastros demonstrativos salvos somente neste navegador.</span></footer>
    </aside>
  );
}
