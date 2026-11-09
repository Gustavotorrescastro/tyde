/** Candidate product analytics contract from the 06/11/2026 Tyde handoff.
 * No production collector is enabled by this module. */
export const ANALYTICS_SCHEMA_VERSION = 1;
export const ANALYTICS_TIME_ZONE = "America/Recife";
export const ANALYTICS_SESSION_IDLE_MS = 30 * 60_000;

export const SCREEN_IDS = ["territorial_workspace"] as const;
export const OVERLAY_IDS = [
  "priority_queue", "sources_panel", "district_investigation", "territorial_actions",
  "territorial_goals", "territorial_progression", "territorial_monitor", "operational_communication",
  "tide_panel", "tutorial",
] as const;
export const FEATURE_IDS = [
  "territory_map", "indicator_comparison", "territory_scope", "territory_selection",
  "ranking_exploration", "district_investigation", "data_sources", "territorial_actions",
  "territorial_goals", "territorial_progression", "monitor_view", "operational_communication",
  "tide_reference", "data_provenance", "onboarding_reference",
] as const;
export const OVERLAY_FEATURES: Record<typeof OVERLAY_IDS[number], typeof FEATURE_IDS[number]> = {
  priority_queue: "ranking_exploration", sources_panel: "data_provenance",
  district_investigation: "district_investigation", territorial_actions: "territorial_actions",
  territorial_goals: "territorial_goals", territorial_progression: "territorial_progression",
  territorial_monitor: "monitor_view", operational_communication: "operational_communication",
  tide_panel: "tide_reference", tutorial: "onboarding_reference",
};
export const CATEGORY_IDS = ["all", "flood", "slope", "trees", "buildings", "tarpaulin", "other"] as const;
export const EVENT_NAMES = [
  "app_opened", "screen_entered", "screen_exited", "visibility_changed", "overlay_changed",
  "indicator_changed", "territory_level_changed", "territory_selected",
  "investigation_year_changed", "investigation_category_changed", "communication_view_changed",
  "action_started", "local_record_saved", "local_record_save_failed", "local_record_cleared",
  "csv_import_result", "source_refresh_result", "tutorial_step_changed", "exposure_checkpoint",
] as const;

export type EventName = typeof EVENT_NAMES[number];
export type Environment = "synthetic" | "development" | "qa" | "demo" | "pilot";
export type AnalyticsEvent = {
  event_id: string;
  event_name: EventName;
  occurred_at: string;
  schema_version: 1;
  app_version: string;
  environment: Environment;
  screen_id: "territorial_workspace";
  tab_id: string;
  actor_id?: string;
  account_id?: string;
  action_id?: string;
  overlay_id?: typeof OVERLAY_IDS[number];
  active_overlay_ids?: Array<typeof OVERLAY_IDS[number]>;
  active_overlay_ids_after?: Array<typeof OVERLAY_IDS[number]>;
  feature_id?: typeof FEATURE_IDS[number];
  change?: "open" | "close";
  visibility_state?: "visible" | "hidden";
  duration_seconds?: number;
  recent_input_bucket?: "under_60s" | "60_to_120s" | "over_120s" | "unknown";
  result_scope?: "browser_local" | "api_remote" | "institutional_workflow";
  result?: "success" | "failure";
  action_type?: "create" | "edit" | "status_update" | "add_evidence" | "save_goal" | "csv_import" | "source_refresh" | "clear";
  resource_kind?: "action" | "goal" | "location" | "contact" | "csv";
  operation?: "create" | "update" | "status_update" | "add_evidence" | "save" | "clear";
  status_category?: "registered" | "in_progress" | "completed" | "cancelled";
  origin?: "map" | "ranking" | "search" | "investigation";
  territory_level?: "district" | "neighborhood";
  rank_bucket?: "top_20" | "middle" | "bottom";
  indicator_id?: "priority" | "sanitation" | "rainfall" | "tide" | "epidemiology";
  previous_indicator_id?: "priority" | "sanitation" | "rainfall" | "tide" | "epidemiology";
  from_level?: "district" | "neighborhood";
  to_level?: "district" | "neighborhood";
  year?: number;
  category_id?: typeof CATEGORY_IDS[number];
  view?: "locations" | "people";
  outcome?: "success" | "invalid" | "failure";
  row_count_bucket?: "zero" | "1_99" | "100_999" | "1000_plus";
  matched_records_bucket?: "zero" | "1_99" | "100_999" | "1000_plus";
  trigger?: "manual" | "visibility_resume" | "scheduled";
  source_id?: "rainfall" | "tide" | "epidemiology" | "civil_defense";
  freshness_bucket?: "current" | "stale" | "unknown";
  step_id?: string;
};

const EVENT_SET = new Set<string>(EVENT_NAMES);
const SCREEN_SET = new Set<string>(SCREEN_IDS);
const OVERLAY_SET = new Set<string>(OVERLAY_IDS);
const FEATURE_SET = new Set<string>(FEATURE_IDS);
const ENVIRONMENT_SET = new Set<string>(["synthetic", "development", "qa", "demo", "pilot"]);
const FIELDS = new Set<keyof AnalyticsEvent>([
  "event_id", "event_name", "occurred_at", "schema_version", "app_version", "environment",
  "screen_id", "tab_id", "actor_id", "account_id", "action_id", "overlay_id",
  "active_overlay_ids", "active_overlay_ids_after", "feature_id", "change", "visibility_state",
  "duration_seconds", "recent_input_bucket", "result_scope", "result", "action_type",
  "resource_kind", "operation", "status_category", "origin", "territory_level", "rank_bucket", "indicator_id",
  "previous_indicator_id", "from_level", "to_level", "year", "category_id", "view", "outcome",
  "row_count_bucket", "matched_records_bucket", "trigger", "source_id", "freshness_bucket", "step_id",
]);
const ENUMS: Partial<Record<keyof AnalyticsEvent, readonly string[]>> = {
  change: ["open", "close"], visibility_state: ["visible", "hidden"],
  recent_input_bucket: ["under_60s", "60_to_120s", "over_120s", "unknown"],
  result_scope: ["browser_local", "api_remote", "institutional_workflow"],
  result: ["success", "failure"], outcome: ["success", "invalid", "failure"],
  origin: ["map", "ranking", "search", "investigation"],
  territory_level: ["district", "neighborhood"], from_level: ["district", "neighborhood"],
  to_level: ["district", "neighborhood"], rank_bucket: ["top_20", "middle", "bottom"],
  view: ["locations", "people"], trigger: ["manual", "visibility_resume", "scheduled"],
  freshness_bucket: ["current", "stale", "unknown"],
  row_count_bucket: ["zero", "1_99", "100_999", "1000_plus"],
  matched_records_bucket: ["zero", "1_99", "100_999", "1000_plus"],
  indicator_id: ["priority", "sanitation", "rainfall", "tide", "epidemiology"],
  previous_indicator_id: ["priority", "sanitation", "rainfall", "tide", "epidemiology"],
  action_type: ["create", "edit", "status_update", "add_evidence", "save_goal", "csv_import", "source_refresh", "clear"],
  resource_kind: ["action", "goal", "location", "contact", "csv"],
  operation: ["create", "update", "status_update", "add_evidence", "save", "clear"],
  status_category: ["registered", "in_progress", "completed", "cancelled"],
  source_id: ["rainfall", "tide", "epidemiology", "civil_defense"],
  category_id: CATEGORY_IDS,
  step_id: ["step_1", "step_2", "step_3", "step_4", "step_5", "step_6"],
};

const REQUIRED: Partial<Record<EventName, readonly (keyof AnalyticsEvent)[]>> = {
  overlay_changed: ["overlay_id", "change", "active_overlay_ids_after"],
  visibility_changed: ["visibility_state", "active_overlay_ids"],
  exposure_checkpoint: ["duration_seconds", "recent_input_bucket", "active_overlay_ids", "visibility_state"],
  action_started: ["action_id", "action_type", "feature_id", "result_scope"],
  local_record_saved: ["action_id", "feature_id", "resource_kind", "operation", "result_scope", "result"],
  local_record_save_failed: ["action_id", "feature_id", "resource_kind", "operation", "result_scope", "result"],
  csv_import_result: ["action_id", "outcome", "row_count_bucket", "matched_records_bucket", "result_scope"],
  source_refresh_result: ["trigger", "outcome"],
  territory_selected: ["origin", "territory_level"],
};

/** Rejects arbitrary keys, raw input, free text and identifiers outside the contract. */
export function validateAnalyticsEvent(value: unknown): AnalyticsEvent {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Evento inválido");
  const event = value as Record<string, unknown>;
  for (const key of Object.keys(event)) if (!FIELDS.has(key as keyof AnalyticsEvent)) throw new Error(`Campo proibido: ${key}`);
  for (const key of ["event_id", "event_name", "occurred_at", "app_version", "environment", "screen_id", "tab_id"]) {
    if (typeof event[key] !== "string" || !event[key]) throw new Error(`Campo obrigatório inválido: ${key}`);
  }
  if (event.schema_version !== ANALYTICS_SCHEMA_VERSION || !EVENT_SET.has(event.event_name as string)
    || !SCREEN_SET.has(event.screen_id as string) || !ENVIRONMENT_SET.has(event.environment as string)
    || !Number.isFinite(Date.parse(event.occurred_at as string))) throw new Error("Envelope inválido");
  for (const key of ["event_id", "tab_id", "app_version", "actor_id", "account_id", "action_id", "category_id", "step_id"] as const) {
    if (event[key] !== undefined && (typeof event[key] !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(event[key]))) throw new Error(`Identificador inválido: ${key}`);
  }
  if (event.overlay_id !== undefined && !OVERLAY_SET.has(event.overlay_id as string)) throw new Error("Overlay inválido");
  if (event.feature_id !== undefined && !FEATURE_SET.has(event.feature_id as string)) throw new Error("Feature inválida");
  for (const key of ["active_overlay_ids", "active_overlay_ids_after"] as const) {
    if (event[key] !== undefined && (!Array.isArray(event[key]) || !(event[key] as unknown[]).every((id) => typeof id === "string" && OVERLAY_SET.has(id)))) throw new Error(`Lista inválida: ${key}`);
  }
  for (const [key, allowed] of Object.entries(ENUMS)) if (event[key] !== undefined && !allowed.includes(event[key] as string)) throw new Error(`Enum inválido: ${key}`);
  if (event.year !== undefined && (!Number.isInteger(event.year) || (event.year as number) < 2000 || (event.year as number) > 2100)) throw new Error("Ano inválido");
  if (event.duration_seconds !== undefined && (typeof event.duration_seconds !== "number" || !Number.isFinite(event.duration_seconds) || event.duration_seconds < 0 || event.duration_seconds > 120)) throw new Error("Duração inválida");
  for (const key of REQUIRED[event.event_name as EventName] ?? []) if (event[key] === undefined) throw new Error(`Campo ausente: ${key}`);
  if (event.event_name === "exposure_checkpoint" && event.visibility_state !== "visible") throw new Error("Checkpoint oculto");
  if ((event.event_name === "local_record_saved" || event.event_name === "local_record_save_failed") && event.result_scope !== "browser_local") throw new Error("Registro local sem escopo local");
  if (event.event_name === "local_record_saved" && event.result !== "success") throw new Error("Resultado de salvamento inconsistente");
  if (event.event_name === "local_record_save_failed" && event.result !== "failure") throw new Error("Resultado de falha inconsistente");
  if ((event.event_name === "csv_import_result" || event.event_name === "local_record_cleared") && event.result_scope !== "browser_local") throw new Error("Resultado local sem escopo local");
  return event as AnalyticsEvent;
}

export function isQualifiedActivity(event: AnalyticsEvent): boolean {
  return ["indicator_changed", "territory_level_changed", "territory_selected", "investigation_year_changed",
    "investigation_category_changed", "communication_view_changed", "action_started", "local_record_cleared",
    "tutorial_step_changed"].includes(event.event_name)
    || (event.event_name === "overlay_changed" && event.change === "open");
}
