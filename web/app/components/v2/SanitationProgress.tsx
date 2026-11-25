"use client";

import { useState } from "react";
import municipal from "../../../data/sanitation-municipal.json";
import operations from "../../../data/sanitation-operations.json";

const REQUEST_CATEGORIES = {
  limpeza: "Limpeza urbana",
  coleta: "Coleta urbana",
  drenagem: "Drenagem e macrodrenagem",
} as const;
type RequestCategory = keyof typeof REQUEST_CATEGORIES;
type RequestYear = {
  year: number;
  end: string;
  daysByMonth: Record<string, number | undefined>;
  byNeighborhood: Record<string, Record<string, number | undefined> | undefined>;
};

const requestYears: RequestYear[] = operations.requests;
const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const integer = new Intl.NumberFormat("pt-BR");
const percent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 2, minimumFractionDigits: 2 });
const points = new Intl.NumberFormat("pt-BR", { signDisplay: "exceptZero", maximumFractionDigits: 2, minimumFractionDigits: 2 });

export function SanitationProgress({ neighborhoodCodes }: { neighborhoodCodes: string[] }) {
  const [category, setCategory] = useState<RequestCategory>("limpeza");
  const [previous, latest] = municipal.editions;
  const latestRequests = requestYears.at(-1);

  return <section className="v2-sanitation-progress" aria-labelledby="v2-sanitation-progress">
    <h3 id="v2-sanitation-progress">Saneamento</h3>

    <section className="v2-sanitation-section" aria-labelledby="v2-municipal-coverage">
      <h4 id="v2-municipal-coverage">Cobertura anual no Recife</h4>
      <p>Percentual da população atendida no município.</p>
      <div className="v2-year-scroll" role="region" aria-labelledby="v2-municipal-coverage" tabIndex={0}>
        <table className="v2-year-table" aria-labelledby="v2-municipal-coverage">
          <thead><tr><th scope="col">Serviço</th><th scope="col">{previous.year}</th><th scope="col">{latest.year}</th><th scope="col">Diferença</th></tr></thead>
          <tbody>{municipal.indicators.map(({ code, label, values: [before, after] }) => <tr key={code}>
            <th scope="row">{label}</th>
            <td>{percent.format(before / 100)}</td>
            <td>{percent.format(after / 100)}</td>
            <td>{points.format(after - before)} p.p.</td>
          </tr>)}</tbody>
        </table>
      </div>
      <div className="v2-sanitation-source-links">{municipal.editions.map(({ year, url }) => <a key={year} href={url} target="_blank" rel="noreferrer">SINISA (ano-base {year})</a>)}</div>
    </section>

    <section className="v2-sanitation-section" aria-labelledby="v2-service-requests">
      <div className="v2-sanitation-heading">
        <h4 id="v2-service-requests">Chamados do 156 no território</h4>
        <label><span>Tipo de chamado</span><select value={category} onChange={(event) => setCategory(event.currentTarget.value as RequestCategory)}>
          {Object.entries(REQUEST_CATEGORIES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select></label>
      </div>
      <div className="v2-year-scroll" role="region" aria-labelledby="v2-service-requests" tabIndex={0}>
        <table className="v2-year-table" aria-labelledby="v2-service-requests">
          <thead><tr><th scope="col">Mês</th>{requestYears.map(({ year }) => <th key={year} scope="col">{year}</th>)}</tr></thead>
          <tbody>{MONTHS.map((label, index) => {
            const month = String(index + 1).padStart(2, "0");
            return <tr key={month}><th scope="row">{label}</th>{requestYears.map(({ year, daysByMonth, byNeighborhood }) => {
              const complete = daysByMonth[month] === new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
              const count = neighborhoodCodes.reduce((sum, code) => sum + (byNeighborhood[code]?.[`${month}:${category}`] ?? 0), 0);
              return <td key={year}>{complete ? integer.format(count) : daysByMonth[month] ? "Parcial" : "—"}</td>;
            })}</tr>;
          })}</tbody>
        </table>
      </div>
      <p>Chamados abertos, agrupados pelo bairro informado. A base de {latestRequests?.year} vai até {latestRequests?.end.split("-").reverse().join("/")}. A comparação usa meses completos.</p>
      <div className="v2-sanitation-source-links"><a href="https://dados.recife.pe.gov.br/dataset/central-de-atendimento-de-servicos-da-emlurb-156" target="_blank" rel="noreferrer">Histórico da EMLURB</a></div>
    </section>

    <details className="v2-sanitation-section">
      <summary>Dados complementares de coleta</summary>
      <p>{integer.format(operations.routes.sectors)} setores e {integer.format(operations.routes.entries)} registros de roteiro na base municipal.</p>
      <dl className="v2-route-frequencies">
        {Object.entries(operations.routes.byFrequency).map(([frequency, count]) => <div key={frequency}>
          <dt>{frequency === "DIARIA" ? "Diária" : frequency === "SEG, QUA, SEX" ? "Seg, qua e sex" : frequency === "TER, QUI, SAB" ? "Ter, qui e sáb" : frequency}</dt>
          <dd>{integer.format(count)}</dd>
        </div>)}
      </dl>
      <div className="v2-sanitation-source-links"><a href="https://dados.recife.pe.gov.br/dataset/roteiro-de-coleta" target="_blank" rel="noreferrer">Roteiros de coleta da EMLURB</a></div>
    </details>
  </section>;
}
