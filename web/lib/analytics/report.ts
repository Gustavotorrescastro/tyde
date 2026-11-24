import { qualifiedActivity, validEvent, type AnalyticsEvent } from "./contract.ts";

type StoredEvent = AnalyticsEvent & { received_at?: string };
const DAY = 86_400_000;
const WEEK = 7 * DAY;
// America/Recife has a fixed UTC-03 offset in the supported pilot window.
export function weekStart(time: number) {
  const local = new Date(time - 3 * 3_600_000);
  const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) + 3 * 3_600_000;
  return midnight - ((local.getUTCDay() + 6) % 7) * DAY;
}
export function splitWeeks(start: number, end: number) {
  const parts: Array<{ week: number; start: number; end: number }> = [];
  for (let cursor = start; cursor < end;) {
    const week = weekStart(cursor); const stop = Math.min(end, week + WEEK);
    parts.push({ week, start: cursor, end: stop }); cursor = stop;
  }
  return parts;
}
export function unionSeconds(intervals: Array<[number, number]>) {
  let end = -Infinity; let total = 0;
  for (const [a, b] of [...intervals].sort((a, b) => a[0] - b[0])) {
    total += Math.max(0, b - Math.max(a, end)); end = Math.max(end, b);
  }
  return total / 1000;
}
export function sessionize(events: StoredEvent[], timeoutMinutes = 30) {
  const states = new Map<string, { id: string; activity: number; index: number }>();
  return [...events].sort((a, b) => Date.parse(a.occurred_at) - Date.parse(b.occurred_at) || a.event_id.localeCompare(b.event_id)).map((event) => {
    // There is no approved actor identity in this implementation. Never combine tabs.
    const key = `${event.environment}:${event.app_version}:${event.tab_id}`;
    const at = Date.parse(event.occurred_at); const qualified = qualifiedActivity(event);
    let state = states.get(key);
    if (!state || (qualified && at - state.activity > timeoutMinutes * 60_000)) {
      state = { id: `v1:${key}:${event.event_id}`, activity: at, index: (state?.index ?? 0) + 1 }; states.set(key, state);
    }
    if (qualified) state.activity = at;
    return { ...event, session_id: state.id, sessionization_version: 1, qualified };
  });
}
type Options = { from: string; to: string; environment: string; appVersion?: string };
export function analyzeAnalytics(input: unknown[], options: Options) {
  const from = Date.parse(options.from); const to = Date.parse(options.to);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) throw new Error("Janela inválida; to é exclusivo.");
  const qa = { duplicates: 0, invalid: 0, clock_skew: 0, late_events: 0, orphan_results: 0, unmatched_starts: 0, conflicting_results: 0, unknown_exposure_seconds: 0, missing_input_seconds: 0, tabs_without_checkpoint: 0 };
  const unique = new Map<string, StoredEvent>();
  for (const row of input) {
    if (!row || typeof row !== "object") { qa.invalid++; continue; }
    const { received_at, ...raw } = row as StoredEvent;
    if (!validEvent(raw)) { qa.invalid++; continue; }
    if (unique.has(raw.event_id)) { qa.duplicates++; continue; }
    if (raw.environment !== options.environment || (options.appVersion && raw.app_version !== options.appVersion)) continue;
    unique.set(raw.event_id, { ...raw, received_at });
  }
  const all = [...unique.values()];
  const selected = all.filter((e) => Date.parse(e.occurred_at) >= from && Date.parse(e.occurred_at) < to);
  for (const e of selected) {
    if (!e.received_at) continue;
    const delay = Date.parse(e.received_at) - Date.parse(e.occurred_at);
    if (delay < -5_000) qa.clock_skew++;
    if (delay > 120_000) qa.late_events++;
  }
  const journeys = sessionize(all);
  const inWindow = journeys.filter((e) => Date.parse(e.occurred_at) >= from && Date.parse(e.occurred_at) < to);
  const operationKey = (e: StoredEvent) => `${e.environment}:${e.app_version}:${e.tab_id}:${e.properties.action_id}`;
  const starts = new Map(all.filter((e) => e.event_name === "action_started").map((e) => [operationKey(e), e]));
  const outcomes = new Map<string, Set<string>>();
  const operations: Record<string, { starts: number; success: number; failure: number; pending: number; success_rate: number | null }> = {};
  const isResult = (e: StoredEvent) => ["local_record_saved", "local_record_save_failed", "csv_import_result", "source_refresh_result"].includes(e.event_name);
  const matchingResult = (start: StoredEvent, result: StoredEvent) => {
    if (start.properties.feature_id !== result.properties.feature_id || Date.parse(result.occurred_at) < Date.parse(start.occurred_at)) return false;
    const type = start.properties.action_type;
    if (type === "source_refresh") return result.event_name === "source_refresh_result" && result.properties.trigger === "manual" && result.properties.source_id === "all";
    if (type === "csv_import") return result.event_name === "csv_import_result";
    return result.event_name.startsWith("local_record_") && result.properties.operation === type && result.properties.resource_kind === start.properties.resource_kind;
  };
  for (const e of all.filter(isResult)) {
    if (e.event_name === "source_refresh_result" && (e.properties.trigger !== "manual" || e.properties.source_id !== "all")) continue;
    const start = starts.get(operationKey(e));
    if (!start || !matchingResult(start, e)) { if (selected.includes(e)) qa.orphan_results++; continue; }
    const values = outcomes.get(operationKey(e)) ?? new Set<string>();
    values.add(String(e.properties.result ?? e.properties.outcome)); outcomes.set(operationKey(e), values);
  }
  for (const start of selected.filter((e) => e.event_name === "action_started")) {
    const key = `${start.properties.feature_id}:${start.properties.action_type}:${start.properties.result_scope}`;
    const metric = operations[key] ??= { starts: 0, success: 0, failure: 0, pending: 0, success_rate: null };
    metric.starts++;
    const result = outcomes.get(operationKey(start));
    if (!result?.size) { metric.pending++; qa.unmatched_starts++; }
    else if (result.size > 1) { metric.pending++; qa.conflicting_results++; }
    else if (result.has("success")) metric.success++;
    else metric.failure++;
    metric.success_rate = metric.success / metric.starts;
  }
  type Week = { start: string; partial: boolean; qualified_events: number; active_tabs: Set<string>; days: Set<string>; intervals: Map<string, Array<[number, number]>>; contexts: Record<string, number>; noInput: Record<string, number>; knownInput: number };
  const weeks = new Map<number, Week>();
  const getWeek = (at: number) => {
    const start = weekStart(at);
    if (!weeks.has(start)) weeks.set(start, { start: new Date(start).toISOString(), partial: from > start || to < start + WEEK || Date.now() < start + WEEK,
      qualified_events: 0, active_tabs: new Set(), days: new Set(), intervals: new Map(), contexts: {}, noInput: {}, knownInput: 0 });
    return weeks.get(start)!;
  };
  for (const e of selected) {
    if (!qualifiedActivity(e)) continue;
    const at = Date.parse(e.occurred_at); const w = getWeek(at); w.qualified_events++;
    const tab = `${e.app_version}:${e.tab_id}`;
    w.active_tabs.add(tab); w.days.add(`${tab}:${new Date(at - 3 * 3_600_000).toISOString().slice(0, 10)}`);
  }
  // Include checkpoints just beyond the window so an interval crossing its end is clipped correctly.
  for (const e of all.filter((e) => e.event_name === "exposure_checkpoint")) {
    const end = Date.parse(e.occurred_at); const duration = Number(e.properties.duration_seconds); const start = end - duration * 1000;
    if (end >= from && end < to) qa.unknown_exposure_seconds += Number(e.properties.unknown_duration_seconds ?? 0);
    if (start >= to || end <= from || !duration) continue;
    for (const part of splitWeeks(Math.max(start, from), Math.min(end, to))) {
      const w = getWeek(part.start); const tab = `${e.app_version}:${e.tab_id}`;
      const intervals = w.intervals.get(tab) ?? []; intervals.push([part.start, part.end]); w.intervals.set(tab, intervals);
      const seconds = (part.end - part.start) / 1000;
      const key = [...e.properties.active_overlay_ids as string[]].sort().join("+") || "none";
      w.contexts[key] = (w.contexts[key] ?? 0) + seconds;
      const known = Number(e.properties.known_input_seconds ?? 0) * seconds / duration;
      w.knownInput += known;
      qa.missing_input_seconds += seconds - known;
      for (const threshold of [60, 120, 300]) {
        const value = e.properties[`no_input_${threshold}_seconds`];
        if (typeof value !== "number") continue;
        // Local counters contain multiple silent subintervals; distribute only their
        // aggregate proportionally when a checkpoint crosses a reporting boundary.
        const overlap = value * seconds / duration;
        w.noInput[String(threshold)] = (w.noInput[String(threshold)] ?? 0) + overlap;
      }
    }
  }
  const features: Record<string, { opens: number; tabs: Set<string>; days: Set<string> }> = {};
  for (const e of selected) {
    if (e.event_name !== "screen_entered" && !(e.event_name === "overlay_changed" && e.properties.change === "open")) continue;
    const name = e.event_name === "screen_entered" ? "territorial_workspace" : String(e.properties.feature_id);
    const metric = features[name] ??= { opens: 0, tabs: new Set(), days: new Set() };
    metric.opens++; metric.tabs.add(`${e.app_version}:${e.tab_id}`);
    metric.days.add(`${e.app_version}:${e.tab_id}:${new Date(Date.parse(e.occurred_at) - 3 * 3_600_000).toISOString().slice(0, 10)}`);
  }
  const paths = new Map<string, string[]>();
  for (const e of inWindow.filter((e) => e.qualified)) {
    const path = paths.get(e.session_id) ?? []; path.push(`${e.event_name}:${e.properties.feature_id ?? e.properties.indicator_id ?? ""}`); paths.set(e.session_id, path);
  }
  const checkpointTabs = new Set(selected.filter((e) => e.event_name === "exposure_checkpoint").map((e) => `${e.app_version}:${e.tab_id}`));
  qa.tabs_without_checkpoint = new Set(selected.filter((e) => e.event_name === "screen_entered" && !checkpointTabs.has(`${e.app_version}:${e.tab_id}`)).map((e) => `${e.app_version}:${e.tab_id}`)).size;
  const featureActivities: Record<string, { actions: number; tabs: Set<string> }> = {};
  for (const e of selected.filter(qualifiedActivity)) {
    const id = String(e.properties.feature_id ?? "territorial_workspace");
    const metric = featureActivities[id] ??= { actions: 0, tabs: new Set() };
    metric.actions++; metric.tabs.add(`${e.app_version}:${e.tab_id}`);
  }
  return {
    definition_version: 1, sessionization_version: 1, timezone: "America/Recife", environment: options.environment,
    window: { from: options.from, to_exclusive: options.to }, events: selected.length, qa,
    data_status: selected.length ? "partial" : "not_measured", coverage: null,
    coverage_reason: "Sem roster, identidade ou denominador de eventos esperados. Exposição observada e coleta de melhor esforço.",
    people: { status: "unavailable", reason: "Sem identidade autorizada e roster." },
    accounts: { status: "unavailable", reason: "Sem associação autoritativa entre pessoa e conta." },
    weeks: [...weeks.values()].sort((a, b) => a.start.localeCompare(b.start)).map((w) => ({
      start: w.start, partial: w.partial, qualified_events: w.qualified_events, active_tabs: w.active_tabs.size, active_tab_days: w.days.size,
      observed_tab_seconds: [...w.intervals.values()].reduce((n, items) => n + unionSeconds(items), 0),
      overlay_context_seconds: w.contexts, no_input_seconds_by_threshold: w.noInput,
      known_input_seconds: w.knownInput,
      no_input_fraction_by_threshold: Object.fromEntries(Object.entries(w.noInput).map(([threshold, seconds]) => [threshold, w.knownInput ? seconds / w.knownInput : null])),
    })),
    input_week_allocation: "proportional_within_checkpoint",
    features: Object.fromEntries(Object.entries(features).map(([id, m]) => [id, { opens: m.opens, tabs: m.tabs.size, tab_days: m.days.size }])),
    feature_activity: Object.fromEntries(Object.entries(featureActivities).map(([id, m]) => [id, { qualified_actions: m.actions, active_documents: m.tabs.size, actions_per_active_document: m.actions / m.tabs.size }])),
    operations, paths: [...paths].map(([session_id, sequence]) => ({ session_id, sequence })),
    sessions: { observed: new Set(inWindow.map((e) => e.session_id)).size, qualified: paths.size,
      sensitivity: Object.fromEntries([15, 30, 60].map((minutes) => [minutes, new Set(sessionize(all, minutes).filter((e) => e.qualified && Date.parse(e.occurred_at) >= from && Date.parse(e.occurred_at) < to).map((e) => e.session_id)).size])),
      note: "Jornadas de aba/documento, sem identidade entre abas ou recargas. Recomputadas a cada relatório para incorporar eventos tardios." },
  };
}
