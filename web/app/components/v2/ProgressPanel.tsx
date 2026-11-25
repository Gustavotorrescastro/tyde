"use client";

import { Activity, Archive, ArrowDownRight, ArrowRight, ArrowUpRight, CalendarRange, Database, Droplets, X } from "lucide-react";
import type { NeighborhoodContext } from "../../../lib/neighborhood-context";
import type { PriorityRankingEntry } from "../../../lib/priority-ranking";

type ProgressPanelProps = {
  selected: NeighborhoodContext;
  priority: PriorityRankingEntry | undefined;
  generatedAt: string;
  storedCycles: number;
  historyOnly?: boolean;
  onClose: () => void;
};

function formatNumber(value: number, digits = 0) {
  return new Intl.NumberFormat("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}

function annualTotal(value: { dengue: number; chikungunya: number; zika: number }) {
  return value.dengue + value.chikungunya + value.zika;
}

export function ProgressPanel({ selected, priority, generatedAt, storedCycles, historyOnly = false, onClose }: ProgressPanelProps) {
  const yearly = Object.entries(selected.epidemiology.byYear).map(([year, values]) => ({
    year,
    total: annualTotal(values),
    available: selected.epidemiology.availability[year],
  }));
  const maxValue = Math.max(...yearly.map((item) => item.total), 1);
  const first = yearly[0]?.total ?? 0;
  const latest = yearly.at(-1)?.total ?? 0;
  const delta = latest - first;
  const DeltaIcon = delta < 0 ? ArrowDownRight : delta > 0 ? ArrowUpRight : ArrowRight;
  const period = `${selected.epidemiology.period.startYear}–${selected.epidemiology.period.endYear}`;

  return (
    <aside className={`v2-progress-panel ${historyOnly ? "is-history" : ""}`} aria-label={`${historyOnly ? "Histórico epidemiológico" : "Progressão"} de ${selected.name}`} data-testid={historyOnly ? "v2-epidemiology-panel" : "v2-progress-panel"}>
      <header>
        <div className="v2-panel-heading">
          <span><CalendarRange size={18} /></span>
          <div><small>{historyOnly ? "Histórico epidemiológico" : "Evolução territorial"}</small><h2>{selected.name}</h2></div>
        </div>
        <button type="button" onClick={onClose} aria-label={historyOnly ? "Fechar histórico" : "Fechar progressão"}><X size={18} /></button>
      </header>

      <div className="v2-progress-summary">
        <div><small>Série disponível</small><strong>{period}</strong><span>histórico epidemiológico</span></div>
        <div><small>Variação no período</small><strong className={delta <= 0 ? "is-positive" : "is-negative"}><DeltaIcon size={17} /> {delta > 0 ? "+" : ""}{formatNumber(delta)}</strong><span>registros anuais</span></div>
        <div><small>Posição atual</small><strong>#{priority?.position ?? "—"}</strong><span>no índice Tyde</span></div>
      </div>

      <section className="v2-history-section">
        <div className="v2-section-heading"><span><Activity size={15} /> Registros por ano</span><small>Dengue, zika e chikungunya agregadas</small></div>
        <div className="v2-history-chart" role="img" aria-label={`Registros epidemiológicos anuais de ${selected.name}, de ${selected.epidemiology.period.startYear} a ${selected.epidemiology.period.endYear}`}>
          {yearly.map((item) => {
            const zikaMissing = item.available?.zika === false;
            return <div className="v2-history-column" key={item.year}>
              <span className="v2-history-value">{formatNumber(item.total)}</span>
              <div className="v2-history-track"><i style={{ height: `${Math.max(6, (item.total / maxValue) * 100)}%` }} /></div>
              <b>{item.year}</b>
              {zikaMissing ? <small title="Zika indisponível neste ano">parcial</small> : <small>completo</small>}
            </div>;
          })}
        </div>
      </section>

      {!historyOnly ? <section className="v2-progress-baselines">
        <div className="v2-baseline-row">
          <span className="v2-baseline-icon is-sanitation"><Droplets size={16} /></span>
          <div><small>Saneamento</small><strong>{formatNumber(selected.sanitation.index, 1)}%</strong><p>Referência estrutural do Censo {selected.sanitation.referenceYear}; novos pontos serão adicionados quando o IBGE publicar outra edição.</p></div>
          <time>{selected.sanitation.referenceYear}</time>
        </div>
        <div className="v2-baseline-row">
          <span className="v2-baseline-icon"><Database size={16} /></span>
          <div><small>Último ciclo Tyde</small><strong>{new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeZone: "America/Recife" }).format(new Date(generatedAt))}</strong><p>Fotografia normalizada preservada com origem, horário e versão da metodologia.</p></div>
          <time>{storedCycles} {storedCycles === 1 ? "ciclo" : "ciclos"}</time>
        </div>
      </section> : null}

      <footer><Archive size={14} /><span>A progressão mostra somente períodos realmente disponíveis. A Tyde não preenche lacunas com valores simulados.</span></footer>
    </aside>
  );
}

export default ProgressPanel;
