"use client";

import { Activity, Archive, ArrowDownRight, ArrowRight, ArrowUpRight, CalendarRange, Database, Droplets, X } from "lucide-react";
import type { NeighborhoodContext } from "../../../lib/neighborhood-context";
import type { PriorityRankingEntry } from "../../../lib/priority-ranking";
import { SanitationProgress } from "./SanitationProgress";

type ProgressPanelProps = {
  selected: NeighborhoodContext;
  priority: PriorityRankingEntry | undefined;
  generatedAt: string;
  storedCycles: number;
  neighborhoodCodes: string[];
  historyOnly?: boolean;
  onClose: () => void;
};

function formatNumber(value: number, digits = 0) {
  return new Intl.NumberFormat("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}

const DISEASES = [
  { id: "dengue", label: "Dengue" },
  { id: "chikungunya", label: "Chikungunya" },
  { id: "zika", label: "Zika" },
] as const;

function formatChange(value: number) {
  return value > 0 ? `+${formatNumber(value)}` : formatNumber(value);
}

export function ProgressPanel({ selected, priority, generatedAt, storedCycles, neighborhoodCodes, historyOnly = false, onClose }: ProgressPanelProps) {
  const yearly = Object.entries(selected.epidemiology.byYear)
    .sort(([left], [right]) => Number(left) - Number(right))
    .map(([year, values]) => {
      const available = selected.epidemiology.availability[year];
      const count = (disease: (typeof DISEASES)[number]["id"]) => available?.[disease] ? values[disease] : null;
      const total = DISEASES.reduce((sum, { id }) => sum + (count(id) ?? 0), 0);
      return { year, count, total, complete: DISEASES.every(({ id }) => count(id) !== null) };
    });
  const maxValue = Math.max(...yearly.map((item) => item.total), 1);
  const completeYears = yearly.filter((item) => item.complete);
  const first = completeYears[0];
  const latest = completeYears.at(-1);
  const delta = first && latest && first !== latest ? latest.total - first.total : null;
  const DeltaIcon = delta === null || delta === 0 ? ArrowRight : delta < 0 ? ArrowDownRight : ArrowUpRight;
  const period = `${selected.epidemiology.period.startYear}–${selected.epidemiology.period.endYear}`;

  return (
    <aside className="v2-progress-panel" aria-label={`${historyOnly ? "Histórico epidemiológico" : "Progressão"} de ${selected.name}`} data-testid={historyOnly ? "v2-epidemiology-panel" : "v2-progress-panel"}>
      <header>
        <div className="v2-panel-heading">
          <span><CalendarRange size={18} /></span>
          <div><small>{historyOnly ? "Histórico epidemiológico" : "Evolução territorial"}</small><h2>{selected.name}</h2></div>
        </div>
        <button type="button" onClick={onClose} aria-label={historyOnly ? "Fechar histórico" : "Fechar progressão"}><X size={18} /></button>
      </header>

      <div className="v2-progress-summary">
        <div><small>Série disponível</small><strong>{period}</strong><span>histórico epidemiológico</span></div>
        <div><small>Variação entre anos completos</small><strong>{delta === null ? "—" : <><DeltaIcon size={17} /> {formatChange(delta)}</>}</strong><span>{delta === null ? "Dados insuficientes" : `Registros de ${first.year} a ${latest?.year}`}</span></div>
        <div><small>Posição atual</small><strong>#{priority?.position ?? "—"}</strong><span>no índice Tyde</span></div>
      </div>

      {historyOnly ? <section className="v2-history-section">
        <div className="v2-section-heading"><span><Activity size={15} /> Registros por ano</span><small>Dengue, zika e chikungunya agregadas</small></div>
        <div className="v2-history-chart" role="img" aria-label={`Registros epidemiológicos anuais de ${selected.name}, de ${selected.epidemiology.period.startYear} a ${selected.epidemiology.period.endYear}`}>
          {yearly.map((item) => <div className="v2-history-column" key={item.year}>
              <span className="v2-history-value">{formatNumber(item.total)}</span>
              <div className="v2-history-track"><i style={{ height: `${(item.total / maxValue) * 100}%` }} /></div>
              <b>{item.year}</b>
              <small>{item.complete ? "completo" : "parcial"}</small>
            </div>)}
        </div>
      </section> : null}

      {!historyOnly ? <>
        <section className="v2-progress-comparison" aria-labelledby="v2-year-comparison">
          <h3 id="v2-year-comparison">Comparação ano a ano</h3>
          <div className="v2-year-scroll" role="region" aria-labelledby="v2-year-comparison" tabIndex={0}>
            <table className="v2-year-table" aria-describedby="v2-year-comparison-note">
              <thead><tr><th scope="col">Ano</th>{DISEASES.map(({ id, label }) => <th scope="col" key={id}>{label}</th>)}<th scope="col">Total</th></tr></thead>
              <tbody>{yearly.map((item, index) => {
                const previous = yearly[index - 1];
                const consecutive = previous && Number(item.year) === Number(previous.year) + 1;
                return <tr key={item.year}>
                  <th scope="row">{item.year}</th>
                  {DISEASES.map(({ id }) => {
                    const count = item.count(id);
                    const previousCount = consecutive ? previous.count(id) : null;
                    return <td key={id}>
                      <strong>{count === null ? "—" : formatNumber(count)}</strong>
                      {count !== null && previousCount !== null ? <small>{formatChange(count - previousCount)}</small> : null}
                    </td>;
                  })}
                  <td><strong>{formatNumber(item.total)}</strong>
                    {!item.complete ? <small>Parcial</small> : consecutive && previous.complete ? <small>{formatChange(item.total - previous.total)}</small> : null}
                  </td>
                </tr>;
              })}</tbody>
            </table>
          </div>
          <p id="v2-year-comparison-note">O número menor indica a diferença em relação ao ano anterior. O traço indica dado indisponível. Totais parciais ficam fora da comparação.</p>
        </section>
        <SanitationProgress neighborhoodCodes={neighborhoodCodes} />
        <section className="v2-progress-baselines">
        <div className="v2-baseline-row">
          <span className="v2-baseline-icon is-sanitation"><Droplets size={16} /></span>
          <div><small>Saneamento</small><strong>{formatNumber(selected.sanitation.index, 1)}%</strong><p>Cobertura de água, esgoto e coleta de lixo no Censo {selected.sanitation.referenceYear}. A base da Tyde tem apenas esse ano de referência.</p></div>
          <time>{selected.sanitation.referenceYear}</time>
        </div>
        <div className="v2-baseline-row">
          <span className="v2-baseline-icon"><Database size={16} /></span>
          <div><small>Último ciclo Tyde</small><strong>{new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeZone: "America/Recife" }).format(new Date(generatedAt))}</strong><p>Fotografia normalizada preservada com origem, horário e versão da metodologia.</p></div>
          <time>{storedCycles} {storedCycles === 1 ? "ciclo" : "ciclos"}</time>
        </div>
        </section>
      </> : null}

      <footer><Archive size={14} /><span>A progressão mostra somente períodos realmente disponíveis. A Tyde não preenche lacunas com valores simulados.</span></footer>
    </aside>
  );
}

export default ProgressPanel;
