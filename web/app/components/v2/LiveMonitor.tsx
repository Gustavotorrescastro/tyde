"use client";

import { MapPinned, RefreshCw, SquareTerminal, X } from "lucide-react";
import { useEffect, useState } from "react";

export type MonitorEvent = {
  id: string;
  time: string;
  region: string;
  message: string;
};

type LiveMonitorProps = {
  events: MonitorEvent[];
  generatedAt: string;
  sourceRefreshPending: boolean;
  onRefreshSources: () => void;
  onClose: () => void;
};

function formatClock(value: Date) {
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "America/Recife",
  }).format(value);
}

function formatEventTime(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Recife",
  }).format(new Date(value));
}

export function LiveMonitor({ events, generatedAt, sourceRefreshPending, onRefreshSources, onClose }: LiveMonitorProps) {
  const [clock, setClock] = useState(() => new Date());

  useEffect(() => {
    const interval = window.setInterval(() => setClock(new Date()), 1_000);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <aside className="v2-live-monitor" aria-label="Monitor territorial ao vivo" data-testid="v2-live-monitor">
      <header>
        <div><span className="v2-monitor-signal"><i /><SquareTerminal size={17} /></span><span><small>Fluxo operacional</small><h2>Monitor territorial</h2></span></div>
        <div className="v2-monitor-clock"><strong>{formatClock(clock)}</strong><small>REC · UTC−03</small></div>
        <button type="button" onClick={onClose} aria-label="Fechar monitor"><X size={17} /></button>
      </header>

      <div className="v2-monitor-statusbar">
        <span><i /> Monitor ativo</span>
        <span>94 territórios observados</span>
        <span>Snapshot: {formatEventTime(generatedAt)}</span>
        <button type="button" onClick={onRefreshSources} disabled={sourceRefreshPending}><RefreshCw size={13} className={sourceRefreshPending ? "is-spinning" : ""} /> Verificar fontes</button>
      </div>

      <div className="v2-terminal" role="log" aria-live="polite" aria-label="Eventos territoriais recentes">
        {events.length ? events.map((event) => (
          <div className="v2-terminal-line territory" key={event.id}>
            <time>{formatEventTime(event.time)}</time>
            <b>ATUALIZAÇÃO</b>
            <strong>{event.region}</strong>
            <p>{event.message}</p>
          </div>
        )) : <div className="v2-terminal-empty"><MapPinned size={18} /><strong>Nenhuma alteração regional nesta sessão.</strong><span>As próximas mudanças de bairro aparecerão aqui.</span></div>}
      </div>

      <footer><MapPinned size={13} /><span>O monitor exibe somente mudanças de status associadas a bairros do Recife.</span></footer>
    </aside>
  );
}
