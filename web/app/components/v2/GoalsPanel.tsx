"use client";

import { Check, CircleGauge, Flag, Save, Target, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { NeighborhoodContext } from "../../../lib/neighborhood-context";
import type { PriorityRankingEntry } from "../../../lib/priority-ranking";
import type { QaEventInput } from "../../../lib/analytics/qa-probe";

type NeighborhoodGoal = {
  sanitationTarget: number;
  priorityTarget: number;
  annualRecordsTarget: number;
  deadline: string;
  updatedAt: string;
};

type GoalsPanelProps = {
  selected: NeighborhoodContext;
  priority: PriorityRankingEntry | undefined;
  onSaved?: (goal: NeighborhoodGoal) => void;
  onAnalytics?: (event: QaEventInput) => void;
  newActionId?: () => string;
  onClose: () => void;
};

const STORAGE_KEY = "tyde-v2-neighborhood-goals";

function currentAnnualRecords(selected: NeighborhoodContext) {
  const latestYear = String(selected.epidemiology.period.endYear);
  const values = selected.epidemiology.byYear[latestYear];
  return values ? values.dengue + values.chikungunya + values.zika : 0;
}

function defaultGoal(selected: NeighborhoodContext, priority: PriorityRankingEntry | undefined): NeighborhoodGoal {
  const currentRecords = currentAnnualRecords(selected);
  return {
    sanitationTarget: Math.min(100, Math.max(Math.ceil(selected.sanitation.index), 90)),
    priorityTarget: Math.max(0, (priority?.priorityScore ?? 50) - 10),
    annualRecordsTarget: Math.max(0, Math.floor(currentRecords * 0.85)),
    deadline: "2027-12-31",
    updatedAt: new Date().toISOString(),
  };
}

function readGoals() {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, NeighborhoodGoal>;
  } catch {
    return {};
  }
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function GoalsPanel({ selected, priority, onSaved, onAnalytics, newActionId, onClose }: GoalsPanelProps) {
  const initialStored = readGoals()[selected.code];
  const [goal, setGoal] = useState<NeighborhoodGoal>(() => initialStored ?? defaultGoal(selected, priority));
  const [saved, setSaved] = useState(Boolean(initialStored));
  const [error, setError] = useState<string | null>(null);
  const annualRecords = currentAnnualRecords(selected);

  const progress = useMemo(() => ({
    sanitation: clamp((selected.sanitation.index / Math.max(goal.sanitationTarget, 1)) * 100, 0, 100),
    priority: priority ? (priority.priorityScore <= goal.priorityTarget ? 100 : clamp((goal.priorityTarget / Math.max(priority.priorityScore, 1)) * 100, 0, 100)) : 0,
    epidemiology: annualRecords <= goal.annualRecordsTarget ? 100 : clamp((goal.annualRecordsTarget / Math.max(annualRecords, 1)) * 100, 0, 100),
  }), [annualRecords, goal, priority, selected.sanitation.index]);

  function update<K extends keyof NeighborhoodGoal>(key: K, value: NeighborhoodGoal[K]) {
    setGoal((current) => ({ ...current, [key]: value }));
    setSaved(false);
  }

  function saveGoal() {
    const action_id = newActionId?.() ?? crypto.randomUUID();
    onAnalytics?.({ event_name: "action_started", action_id, feature_id: "territorial_goals", action_type: "save_goal", result_scope: "browser_local" });
    const next = { ...goal, updatedAt: new Date().toISOString() };
    try {
      const goals = readGoals();
      goals[selected.code] = next;
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(goals));
      setGoal(next);
      setSaved(true);
      setError(null);
      onAnalytics?.({ event_name: "local_record_saved", action_id, feature_id: "territorial_goals", resource_kind: "goal", operation: "save", result_scope: "browser_local", result: "success" });
      onSaved?.(next);
    } catch {
      setError("Não foi possível salvar as metas neste navegador.");
      onAnalytics?.({ event_name: "local_record_save_failed", action_id, feature_id: "territorial_goals", resource_kind: "goal", operation: "save", result_scope: "browser_local", result: "failure" });
    }
  }

  return (
    <aside className="v2-goals-panel" aria-label={`Metas para ${selected.name}`} data-testid="v2-goals-panel">
      <header>
        <div className="v2-panel-heading">
          <span><Target size={18} /></span>
          <div><small>Planejamento territorial</small><h2>Metas para {selected.name}</h2></div>
        </div>
        <button type="button" onClick={onClose} aria-label="Fechar metas"><X size={18} /></button>
      </header>

      <div className="v2-goals-intro"><Flag size={16} /><p>Defina resultados verificáveis para o território. A chuva e a maré permanecem como contexto, não como metas de desempenho público.</p></div>

      <section className="v2-goal-list">
        <article>
          <div className="v2-goal-label"><span>Saneamento</span><b>{selected.sanitation.index.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% atual</b></div>
          <div className="v2-goal-control"><label>Chegar a <input type="number" min="0" max="100" step="0.1" value={goal.sanitationTarget} onChange={(event) => update("sanitationTarget", clamp(Number(event.target.value), 0, 100))} /><span>%</span></label><div className="v2-goal-progress"><i style={{ width: `${progress.sanitation}%` }} /></div></div>
        </article>
        <article>
          <div className="v2-goal-label"><span>Índice de prioridade</span><b>{priority?.priorityScore ?? "—"}/100 atual</b></div>
          <div className="v2-goal-control"><label>Reduzir para <input type="number" min="0" max="100" value={goal.priorityTarget} onChange={(event) => update("priorityTarget", clamp(Number(event.target.value), 0, 100))} /><span>pontos</span></label><div className="v2-goal-progress"><i style={{ width: `${progress.priority}%` }} /></div></div>
        </article>
        <article>
          <div className="v2-goal-label"><span>Registros anuais agregados</span><b>{annualRecords.toLocaleString("pt-BR")} em {selected.epidemiology.period.endYear}</b></div>
          <div className="v2-goal-control"><label>Reduzir para <input type="number" min="0" step="1" value={goal.annualRecordsTarget} onChange={(event) => update("annualRecordsTarget", Math.max(0, Number(event.target.value)))} /><span>registros</span></label><div className="v2-goal-progress"><i style={{ width: `${progress.epidemiology}%` }} /></div></div>
        </article>
      </section>

      <label className="v2-goal-deadline"><span>Prazo da meta</span><input type="date" value={goal.deadline} onChange={(event) => update("deadline", event.target.value)} /></label>

      <div className="v2-goal-overview">
        <CircleGauge size={17} />
        <span><strong>{Math.round((progress.sanitation + progress.priority + progress.epidemiology) / 3)}%</strong><small>avanço médio sobre as três metas</small></span>
        {saved ? <em><Check size={13} /> Salva neste dispositivo</em> : <em>Alterações pendentes</em>}
      </div>

      <footer><p>Metas locais do MVP. A persistência institucional entrará junto ao banco territorial da Tyde.</p>{error ? <p role="alert">{error}</p> : null}<button type="button" onClick={saveGoal}><Save size={15} /> Salvar metas</button></footer>
    </aside>
  );
}

export default GoalsPanel;
