"use client";

import { ExternalLink, Navigation, Waves, X } from "lucide-react";
import type { TideEvent, TideSnapshot } from "../../../lib/neighborhood-context";

export type TideSourceDetails = {
  name: string;
  station: string;
  url: string;
  referenceDatum: string;
  meanLevelMeters: number;
  stationCoordinates: [number, number];
};

type TidePanelProps = {
  snapshot: TideSnapshot | null;
  events: TideEvent[];
  source: TideSourceDetails;
  onClose: () => void;
};

function formatNumber(value: number) {
  return new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

function formatDay(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "America/Recife" }).format(new Date(value));
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Recife" }).format(new Date(value));
}

function trendLabel(trend: TideSnapshot["trend"] | undefined) {
  if (trend === "rising") return "Maré enchendo";
  if (trend === "falling") return "Maré vazando";
  return "Próxima da virada";
}

export function TidePanel({ snapshot, events, source, onClose }: TidePanelProps) {
  const referenceTime = Date.parse(snapshot?.evaluatedAt ?? new Date().toISOString());
  const upcoming = events.filter((event) => Date.parse(event.time) >= referenceTime).slice(0, 8);
  const levelPercent = snapshot ? Math.max(8, Math.min(92, (snapshot.heightMeters / 3) * 100)) : 0;

  return (
    <aside className="v2-tide-panel" aria-label="Tábua de maré do Porto do Recife" data-testid="v2-tide-panel">
      <header>
        <div className="v2-tide-heading"><span><Waves size={18} /></span><div><small>CHM · referência municipal</small><h2>Tábua de maré</h2></div></div>
        <button type="button" onClick={onClose} aria-label="Fechar tábua de maré"><X size={17} /></button>
      </header>

      <div className="v2-tide-overview">
        <div className="v2-tide-now">
          <small>Agora no {source.station}</small>
          <strong>{snapshot ? `${formatNumber(snapshot.heightMeters)} m` : "N/D"}</strong>
          <span>{snapshot ? trendLabel(snapshot.trend) : "Fora do período disponível"}</span>
        </div>
        <div className="v2-tide-gauge" aria-label={snapshot ? `Nível estimado de ${formatNumber(snapshot.heightMeters)} metros` : "Nível indisponível"}>
          <span>3,0 m</span><div><i style={{ height: `${levelPercent}%` }} /></div><span>0,0 m</span>
        </div>
        <div className="v2-next-tide">
          <small>Próximo extremo</small>
          <strong>{snapshot ? `${formatNumber(snapshot.nextEvent.heightMeters)} m` : "N/D"}</strong>
          <span>{snapshot ? `${formatDay(snapshot.nextEvent.time)} · ${formatTime(snapshot.nextEvent.time)}` : source.station}</span>
        </div>
      </div>

      <div className="v2-tide-table">
        <div className="v2-tide-table-head"><span>Próximos eventos oficiais</span><span>Horário</span><span>Altura</span></div>
        {upcoming.map((event) => (
          <div key={event.time}>
            <span><i className={event.heightMeters >= source.meanLevelMeters ? "high" : "low"} />{event.heightMeters >= source.meanLevelMeters ? "Preamar" : "Baixa-mar"}<small>{formatDay(event.time)}</small></span>
            <time>{formatTime(event.time)}</time>
            <strong>{formatNumber(event.heightMeters)} m</strong>
          </div>
        ))}
        {!upcoming.length ? <p>Não há eventos posteriores no recorte anual carregado.</p> : null}
      </div>

      <footer>
        <span><Navigation size={14} /> {source.stationCoordinates[1].toFixed(4)}, {source.stationCoordinates[0].toFixed(4)} · {source.referenceDatum}</span>
        <a href={source.url} target="_blank" rel="noreferrer">Abrir tábua oficial <ExternalLink size={13} /></a>
      </footer>
    </aside>
  );
}

