import { Info, Waves } from "lucide-react";
import {
  PRIORITY_METHOD_VERSION,
  RAINFALL_REFERENCE_MM,
  type PriorityLevel,
  type PriorityRankingEntry,
} from "../../lib/priority-ranking.js";

type PriorityRankingProps = {
  ranking: PriorityRankingEntry[];
  selectedCode: string;
  tideHeightMeters: number | null;
  tideTrend: string;
  onSelect: (code: string) => void;
};

const levelMeta: Record<PriorityLevel, { label: string; description: string; color: string }> = {
  top20: { label: "Top 20%", description: "Primeiro quinto do ranking relativo", color: "#2c54a4" },
  next30: { label: "20–50%", description: "Da faixa de 20% até metade do ranking", color: "#e0a207" },
  remaining: { label: "Demais", description: "Segunda metade do ranking", color: "#929297" },
};

function formatNumber(value: number, digits = 1) {
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function PriorityRanking({ ranking, selectedCode, tideHeightMeters, tideTrend, onSelect }: PriorityRankingProps) {
  const selected = ranking.find((item) => item.code === selectedCode) ?? ranking[0];

  return (
    <section className="priority-ranking" id="priority-ranking-panel" role="tabpanel" aria-labelledby="priority-ranking-tab" data-testid="priority-ranking">
      <div className="priority-selected-summary" aria-live="polite">
        <span><small>Selecionado no ranking</small><strong>#{selected.position} · {selected.name}</strong></span>
        <em>{selected.priorityScore}<small>/100</small></em>
      </div>
      <div className="priority-shared-context"><Waves size={15} /><span><strong>Contexto municipal</strong><small>Maré {tideHeightMeters === null ? "indisponível" : `${formatNumber(tideHeightMeters, 2)} m · ${tideTrend}`} — não altera a ordem.</small></span></div>
      <div className="priority-columns"><span># · Bairro</span><span>Faixa · índice</span></div>
      <div className="priority-list">
        {ranking.map((item) => {
          const meta = levelMeta[item.level];
          return (
            <button
              type="button"
              key={item.code}
              className={selectedCode === item.code ? "active" : ""}
              onClick={() => onSelect(item.code)}
              aria-pressed={selectedCode === item.code}
              aria-label={`${item.position}º ${item.name}, faixa relativa ${meta.label}, índice operacional ${item.priorityScore} de 100`}
              title={`Déficit de saneamento ${formatNumber(item.components.sanitation)} · chuva ${formatNumber(item.components.rainfall)} · histórico agregado ${formatNumber(item.components.epidemiology)}`}
            >
              <b>{item.position}</b>
              <i style={{ background: meta.color }} />
              <span><strong>{item.name}</strong><small>Saneamento {formatNumber(item.sanitationIndex)}% · chuva {formatNumber(item.rainfall24hMm)} mm</small></span>
              <span className={`priority-level-badge priority-${item.level}`} title={meta.description}>{meta.label}</span>
              <em>{item.priorityScore}</em>
            </button>
          );
        })}
      </div>
      <details className="priority-methodology">
        <summary><Info size={13} /> Como o índice é calculado</summary>
        <p>50% déficit de saneamento · 30% chuva em 24 h (escala provisória até {RAINFALL_REFERENCE_MM} mm) · 20% histórico agregado.</p>
        <p>O histórico equilibra posição relativa da taxa por 100 mil e do volume de registros. Método {PRIORITY_METHOD_VERSION}; pesos sujeitos a validação institucional.</p>
      </details>
      <p className="priority-note">Triagem operacional relativa e provisória. Não é diagnóstico, previsão de doença ou alerta epidemiológico; a lacuna de Zika 2021 permanece documentada na ficha.</p>
    </section>
  );
}
