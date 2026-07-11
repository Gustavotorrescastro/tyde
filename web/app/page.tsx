"use client";

import {
  Activity,
  Ambulance,
  ArrowUpRight,
  Bot,
  Clock3,
  Database,
  Flame,
  HeartPulse,
  Info,
  Layers3,
  LocateFixed,
  MapPin,
  MapPinned,
  Navigation,
  Radar,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  TriangleAlert,
  X,
} from "lucide-react";
import { type FormEvent, useMemo, useState } from "react";
import InteractiveMap, {
  featureCenter,
  type NeighborhoodCollection,
  type RouteState,
} from "./components/InteractiveMap";
import epidemiologyJson from "./epidemiology.json";
import RecifeGeometry from "./recife-neighborhoods.json";

type DiseaseId = "dengue" | "chikungunya";
type AlertStatus = "critical" | "moderate" | "light" | "nodata";

type ChatMessage = {
  id: number;
  role: "assistant" | "user";
  content: string;
};

type DiseaseRecord = {
  week: number;
  year: number;
  weekStartDate: string;
  reportedCasesWeek: number | null;
  estimatedCasesWeek: number | null;
  estimatedCasesMin: number | null;
  estimatedCasesMax: number | null;
  accumulatedNotifications: number | null;
  incidence100k: number | null;
  alertLevel: number | null;
  reproductionNumber: number | null;
  population: number | null;
  modelVersion: string | null;
};

type MunicipalityDatum = {
  code: string;
  name: string;
  diseases: Record<"dengue" | "chikungunya" | "zika", DiseaseRecord | null>;
};

type EpidemiologySnapshot = {
  meta: {
    period: { year: number; weekStart: number; weekEnd: number };
    sources: {
      municipalityAlerts: { name: string; url: string; method: string };
    };
  };
  municipalities: MunicipalityDatum[];
};

const snapshot = epidemiologyJson as EpidemiologySnapshot;
const geography = RecifeGeometry as unknown as NeighborhoodCollection;
const recifeMunicipality = snapshot.municipalities.find((municipality) => municipality.code === "2611606")
  ?? (() => { throw new Error("O recorte epidemiológico municipal do Recife não está disponível."); })();

const diseaseOptions: { id: DiseaseId; label: string }[] = [
  { id: "dengue", label: "Dengue" },
  { id: "chikungunya", label: "Chikungunya" },
];

const diseaseLabels: Record<DiseaseId, string> = {
  dengue: "Dengue",
  chikungunya: "Chikungunya",
};

const alertMeta: Record<AlertStatus, { label: string; message: string }> = {
  critical: { label: "Vermelho", message: "O município está em nível de alerta vermelho no InfoDengue." },
  moderate: { label: "Atenção", message: "O município está em nível de atenção no InfoDengue." },
  light: { label: "Verde", message: "O município está em nível verde no InfoDengue." },
  nodata: { label: "Sem dado", message: "Não há nível municipal disponível para o período." },
};

const rpaOptions = [1, 2, 3, 4, 5, 6] as const;

const emergencyContacts = [
  { label: "SAMU", number: "192", href: "tel:192", icon: Ambulance },
  { label: "Bombeiros", number: "193", href: "tel:193", icon: Flame },
  { label: "Defesa Civil", number: "199", href: "tel:199", icon: ShieldAlert },
  { label: "CIEVS PE", number: "24h", href: "tel:+5581994884267", icon: HeartPulse },
];

function alertStatusFor(record: DiseaseRecord | null): AlertStatus {
  if (!record?.alertLevel) return "nodata";
  if (record.alertLevel >= 4) return "critical";
  if (record.alertLevel >= 2) return "moderate";
  return "light";
}

function formatInteger(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(value);
}

function formatDecimal(value: number | null | undefined, maximumFractionDigits = 1) {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits }).format(value);
}

export default function TydeCommandCenter() {
  const [disease, setDisease] = useState<DiseaseId>("dengue");
  const [selectedCode, setSelectedCode] = useState("19");
  const [activeRpa, setActiveRpa] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [routeRequest, setRouteRequest] = useState(0);
  const [routeMode, setRouteMode] = useState<"geolocation" | "map">("geolocation");
  const [routeState, setRouteState] = useState<RouteState>({ status: "idle" });
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      id: 1,
      role: "assistant",
      content: "Posso preparar um resumo territorial do bairro selecionado ou orientar sobre como agir em uma emergência.",
    },
  ]);

  const neighborhoods = useMemo(
    () => [...geography.features].sort((left, right) => left.properties.name.localeCompare(right.properties.name, "pt-BR")),
    [],
  );

  const neighborhoodByCode = useMemo(
    () => new Map(neighborhoods.map((feature) => [feature.properties.code, feature])),
    [neighborhoods],
  );

  const rpaCounts = useMemo(() => neighborhoods.reduce((counts, feature) => {
    counts[feature.properties.rpa] = (counts[feature.properties.rpa] ?? 0) + 1;
    return counts;
  }, {} as Record<number, number>), [neighborhoods]);

  const visibleNeighborhoods = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("pt-BR");
    return neighborhoods.filter((feature) => {
      const matchesRpa = activeRpa === null || feature.properties.rpa === activeRpa;
      const matchesQuery = !normalized || feature.properties.name.toLocaleLowerCase("pt-BR").includes(normalized);
      return matchesRpa && matchesQuery;
    });
  }, [activeRpa, neighborhoods, query]);

  const selectedFeature = neighborhoodByCode.get(selectedCode) ?? neighborhoods[0];
  const selectedNeighborhood = selectedFeature.properties;
  const selectedDestination = featureCenter(selectedFeature);
  const selectedRecord = recifeMunicipality.diseases[disease];
  const selectedAlert = alertStatusFor(selectedRecord);
  const externalRouteUrl = `https://www.google.com/maps/dir/?api=1&destination=${selectedDestination[1]},${selectedDestination[0]}`;

  function selectNeighborhood(code: string) {
    setSelectedCode(code);
    setRouteState({ status: "idle" });
  }

  function selectDisease(nextDisease: DiseaseId) {
    setDisease(nextDisease);
    setRouteState({ status: "idle" });
  }

  function routeStatusText() {
    if (routeState.status === "locating") return "Obtendo sua localização…";
    if (routeState.status === "select-origin") return "Clique no mapa para definir a origem.";
    if (routeState.status === "loading") return "Calculando rota…";
    if (routeState.status === "success") return `${formatDecimal(routeState.distanceKm)} km · ${formatInteger(routeState.durationMinutes)} min`;
    if (routeState.status === "error") return routeState.message;
    return null;
  }

  function submitChatMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = chatInput.trim();
    if (!message) return;

    setChatMessages((current) => [
      ...current,
      { id: Date.now(), role: "user", content: message },
      {
        id: Date.now() + 1,
        role: "assistant",
        content: "A conexão com a IA será adicionada na próxima etapa. Sua pergunta e o contexto territorial já estão prontos para serem enviados.",
      },
    ]);
    setChatInput("");
  }

  function selectChatPrompt(prompt: string) {
    setChatInput(prompt);
  }

  return (
    <main className="ops-app">
      <header className="ops-header">
        <div className="brand-lockup" aria-label="Tyde Comando Territorial">
          <span className="brand-symbol"><Activity size={19} /></span>
          <span><strong>TYDE</strong><small>Comando territorial</small></span>
        </div>

        <div className="header-location">
          <MapPin size={15} />
          <span><small>Território monitorado</small><strong>Recife · PE</strong></span>
        </div>

        <div className="data-badge" title="Limites oficiais da Prefeitura do Recife e indicador municipal do InfoDengue">
          <span className="live-dot" aria-hidden="true" />
          <Database size={14} />
          <span><strong>Malha oficial</strong><small>94 bairros · 6 RPAs</small></span>
        </div>
      </header>

      <section className="state-strip" aria-label={`Resumo municipal de ${diseaseLabels[disease]}`}>
        <div><span>Notificações no ano</span><strong>{formatInteger(selectedRecord?.accumulatedNotifications)}</strong></div>
        <div><span>Incidência municipal</span><strong>{formatDecimal(selectedRecord?.incidence100k)}</strong><small>/100 mil</small></div>
        <div><span>Estimativa semanal</span><strong>{formatInteger(selectedRecord?.estimatedCasesWeek)}</strong></div>
        <a href={snapshot.meta.sources.municipalityAlerts.url} target="_blank" rel="noreferrer">
          Recife · SE {selectedRecord?.week ?? snapshot.meta.period.weekEnd}/{snapshot.meta.period.year} <ArrowUpRight size={12} />
        </a>
      </section>

      <div className="ops-workspace">
        <aside className="signals-panel" aria-label="Navegação pelos bairros do Recife">
          <div className="panel-heading">
            <div><span className="eyebrow">Território</span><h1>Bairros do Recife</h1></div>
            <Radar size={18} />
          </div>

          <div className="disease-switch" role="group" aria-label="Indicador municipal exibido">
            {diseaseOptions.map((option) => (
              <button key={option.id} type="button" className={disease === option.id ? "active" : ""} onClick={() => selectDisease(option.id)} aria-pressed={disease === option.id}>
                {option.label}
              </button>
            ))}
          </div>
          <p className="scale-note">Indicador epidemiológico em escala municipal</p>

          <div className="rpa-filter" role="group" aria-label="Filtrar bairros por RPA">
            <button type="button" className={activeRpa === null ? "active" : ""} onClick={() => setActiveRpa(null)} aria-pressed={activeRpa === null}>
              Todas <strong>{neighborhoods.length}</strong>
            </button>
            {rpaOptions.map((rpa) => (
              <button key={rpa} type="button" className={activeRpa === rpa ? "active" : ""} onClick={() => setActiveRpa((current) => current === rpa ? null : rpa)} aria-pressed={activeRpa === rpa}>
                RPA {rpa} <strong>{rpaCounts[rpa]}</strong>
              </button>
            ))}
          </div>

          <label className="neighborhood-search">
            <Search size={14} />
            <span className="sr-only">Buscar bairro</span>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar entre os 94 bairros" />
          </label>

          <div className="neighborhood-list">
            <div className="list-columns"><span>Bairro</span><span>Região</span></div>
            {visibleNeighborhoods.map((feature) => {
              const neighborhood = feature.properties;
              return (
                <button key={neighborhood.code} type="button" className={selectedCode === neighborhood.code ? "active" : ""} onClick={() => selectNeighborhood(neighborhood.code)}>
                  <i className={`region-swatch swatch-rpa-${neighborhood.rpa}`} />
                  <span><strong>{neighborhood.name}</strong><small>Microrregião {neighborhood.microregion}</small></span>
                  <b>RPA {neighborhood.rpa}</b>
                </button>
              );
            })}
            {visibleNeighborhoods.length === 0 && <p className="empty-list">Nenhum bairro encontrado neste filtro.</p>}
          </div>
        </aside>

        <section className="map-shell" aria-labelledby="map-heading">
          <header className="map-shell-header">
            <div><span className="eyebrow">Malha oficial</span><h2 id="map-heading">Recife · 94 bairros</h2></div>
            <div className="map-data-date"><Clock3 size={13} /> Atualizada em 02 mar 2026</div>
          </header>
          <InteractiveMap
            collection={geography}
            selectedCode={selectedNeighborhood.code}
            highlightedRpa={activeRpa}
            routeRequest={routeRequest}
            routeMode={routeMode}
            onSelect={selectNeighborhood}
            onRouteState={setRouteState}
          />
        </section>

        <aside className="context-panel" aria-label="Detalhes do bairro selecionado">
          <section key={selectedNeighborhood.code} className="selected-region selected-region-animated">
            <div className="selected-topline">
              <span>Bairro selecionado</span>
              <span className={`rpa-chip rpa-chip-${selectedNeighborhood.rpa}`}>RPA {selectedNeighborhood.rpa}</span>
            </div>
            <h2>{selectedNeighborhood.name}</h2>
            <p>Microrregião {selectedNeighborhood.microregion} · código {selectedNeighborhood.code}</p>
          </section>

          <section className="region-metrics" aria-label={`Dados territoriais de ${selectedNeighborhood.name}`}>
            <div><span>Área territorial</span><strong>{formatDecimal(selectedNeighborhood.areaKm2, 2)}</strong><small>km²</small></div>
            <div><span>RPA</span><strong>{selectedNeighborhood.rpa}</strong></div>
            <div><span>Microrregião</span><strong>{selectedNeighborhood.microregion}</strong></div>
          </section>

          <section className={`municipal-reading reading-${selectedAlert}`}>
            <span><Info size={15} /></span>
            <div>
              <small>Leitura municipal · {diseaseLabels[disease]}</small>
              <strong>{alertMeta[selectedAlert].message}</strong>
              <p>As cores do mapa identificam RPAs, não risco por bairro.</p>
            </div>
          </section>

          <section className="route-section">
            <button type="button" className="route-button" onClick={() => { setRouteMode("geolocation"); setRouteRequest((value) => value + 1); }}>
              <LocateFixed size={16} /> Traçar rota
            </button>
            <button type="button" className="manual-origin-button" onClick={() => { setRouteMode("map"); setRouteRequest((value) => value + 1); }} title="Definir origem no mapa" aria-label="Definir origem no mapa"><MapPinned size={16} /></button>
            <a href={externalRouteUrl} target="_blank" rel="noreferrer" title="Abrir navegação externa" aria-label="Abrir navegação externa"><Navigation size={16} /></a>
            {routeStatusText() && <p className={`route-state route-${routeState.status}`} role="status">{routeStatusText()}</p>}
          </section>

          <details className="method-details">
            <summary>Fonte e escala dos dados</summary>
            <p>Limites, nomes, RPAs e microrregiões: Prefeitura do Recife, Portal de Dados Abertos (ODbL). O indicador epidemiológico é municipal e não foi distribuído artificialmente entre bairros.</p>
            <div>
              <a href="https://dados.recife.pe.gov.br/pt_BR/dataset/area-urbana/resource/5c67ce14-1799-40c4-a37c-9daa04d1761c" target="_blank" rel="noreferrer">Dados Recife <ArrowUpRight size={11} /></a>
              <a href={snapshot.meta.sources.municipalityAlerts.url} target="_blank" rel="noreferrer">InfoDengue <ArrowUpRight size={11} /></a>
            </div>
          </details>

          <section className="response-hub" aria-labelledby="hub-title">
            <div className="hub-title"><span className="eyebrow">Resposta</span><h3 id="hub-title">Canais rápidos</h3></div>
            <div className="response-grid">
              {emergencyContacts.map((contact) => {
                const Icon = contact.icon;
                return (
                  <a key={contact.label} href={contact.href} title={contact.label} aria-label={`Ligar para ${contact.label}: ${contact.number}`}>
                    <Icon size={15} /><span>{contact.label}</span><strong>{contact.number}</strong>
                  </a>
                );
              })}
            </div>
          </section>
        </aside>
      </div>

      <div className="territory-status" aria-hidden="true"><Layers3 size={12} /> 94 limites carregados</div>

      <button
        type="button"
        className={`ai-chat-trigger ${isChatOpen ? "is-open" : ""}`}
        onClick={() => setIsChatOpen((current) => !current)}
        aria-expanded={isChatOpen}
        aria-controls="ai-chat-panel"
      >
        {isChatOpen ? <X size={19} /> : <Sparkles size={19} />}
        <span>{isChatOpen ? "Fechar" : "Pergunte à IA"}</span>
      </button>

      {isChatOpen && (
        <aside id="ai-chat-panel" className="ai-chat-panel" aria-label="Assistente de inteligência territorial">
          <header className="ai-chat-header">
            <span className="ai-chat-avatar"><Bot size={18} /></span>
            <div>
              <strong>Assistente TYDE</strong>
              <small><i /> Contexto: {selectedNeighborhood.name}</small>
            </div>
            <button type="button" onClick={() => setIsChatOpen(false)} aria-label="Fechar assistente"><X size={17} /></button>
          </header>

          <div className="ai-chat-context">
            <MapPin size={13} />
            <span><strong>{selectedNeighborhood.name}</strong> · RPA {selectedNeighborhood.rpa} · Microrregião {selectedNeighborhood.microregion}</span>
          </div>

          <div className="ai-chat-messages" aria-live="polite">
            {chatMessages.map((message) => (
              <div key={message.id} className={`chat-message chat-message-${message.role}`}>
                {message.role === "assistant" && <Bot size={14} />}
                <p>{message.content}</p>
              </div>
            ))}
          </div>

          <div className="ai-chat-prompts" aria-label="Perguntas sugeridas">
            <button type="button" onClick={() => selectChatPrompt(`Resuma a situação do bairro ${selectedNeighborhood.name}, incluindo riscos, alertas, rotas, ações comunitárias e próximos passos.`)}>
              <Sparkles size={14} />
              <span><strong>Resumo do bairro</strong><small>Riscos, alertas, rotas e ações locais</small></span>
            </button>
            <button type="button" onClick={() => selectChatPrompt("O que devo fazer em uma situação de emergência?")}>
              <TriangleAlert size={14} />
              <span><strong>Orientação de emergência</strong><small>Passos imediatos e canais de resposta</small></span>
            </button>
          </div>

          <form className="ai-chat-form" onSubmit={submitChatMessage}>
            <label>
              <span className="sr-only">Mensagem para o assistente</span>
              <textarea
                value={chatInput}
                onChange={(event) => setChatInput(event.target.value)}
                placeholder={`Pergunte sobre ${selectedNeighborhood.name}`}
                rows={2}
              />
            </label>
            <button type="submit" disabled={!chatInput.trim()} aria-label="Enviar mensagem"><Send size={16} /></button>
          </form>
          <p className="ai-chat-disclaimer">Em risco imediato, ligue 192, 193 ou 199. A IA não substitui os órgãos de emergência.</p>
        </aside>
      )}
    </main>
  );
}
