// Contract v1, based on Métricas e Eventos de Analytics (06/11).
// Only closed vocabularies and bounded measurements cross the collection boundary.
export const OVERLAYS = {
  priority_queue: "ranking_exploration", district_investigation: "district_investigation",
  territorial_actions: "territorial_actions", territorial_goals: "territorial_goals",
  territorial_progression: "territorial_progression", territorial_monitor: "monitor_view",
  operational_communication: "operational_communication", tide_panel: "tide_reference",
  sources_panel: "data_provenance", tutorial: "onboarding_reference",
} as const;
export type OverlayId = keyof typeof OVERLAYS;
export const ENVIRONMENTS = ["development", "preview", "production", "test", "demo", "synthetic"] as const;
export type Environment = typeof ENVIRONMENTS[number];
type Rule = readonly string[] | "overlays" | "uuid" | "seconds" | "year";
const level = ["district", "neighborhood"];
const indicators = ["priority", "sanitation", "rainfall", "epidemiology", "tide"];
const features = [...Object.values(OVERLAYS), "territory_map", "indicator_comparison", "territory_scope", "territory_selection", "data_sources", "display_preference"];
const operations = ["create", "update", "add_evidence", "status_update", "save", "csv_import", "source_refresh"];
const buckets = ["zero", "1_to_10", "11_to_100", "101_to_1000", "over_1000"];
const properties: Record<string, Rule> = {
  feature_id: features, overlay_id: Object.keys(OVERLAYS), active_overlay_ids: "overlays", active_overlay_ids_after: "overlays",
  territory_level: level, from_level: level, to_level: level,
  indicator_id: indicators, previous_indicator_id: indicators, origin: ["map", "ranking", "search", "investigation"],
  change: ["open", "close"], reason: ["mount", "unmount", "pagehide", "resume"],
  visibility_state: ["visible", "hidden"], action_id: "uuid", span_id: "uuid",
  action_type: operations, operation: operations, result_scope: ["browser_local", "source_check"],
  resource_kind: ["action", "goal", "location", "contact", "csv_import"], result: ["success", "failure"],
  status_category: ["registered", "in_progress", "completed", "cancelled"],
  outcome: ["success", "failure"], trigger: ["manual", "visibility_resume", "scheduled"],
  source_id: ["all", "rainfall", "sanitation", "epidemiology", "tide", "river-level", "cemaden", "civil-defense"],
  freshness_bucket: ["recent", "stale", "reachable", "unavailable", "unknown"],
  view: ["locations", "people"], preference: ["light", "dark"],
  year: "year", category_id: ["all", "flood", "landslide", "trees", "buildings", "tarpaulin", "other"],
  step_id: ["territory", "indicators", "layers", "scope_queue", "management", "sources"],
  row_count_bucket: buckets, matched_records_bucket: buckets,
  duration_seconds: "seconds", unknown_duration_seconds: "seconds",
  no_input_60_seconds: "seconds", no_input_120_seconds: "seconds", no_input_300_seconds: "seconds",
  known_input_seconds: "seconds",
  recent_input_bucket: ["under_60s", "60_to_120s", "120_to_300s", "over_300s", "unknown"],
};
// Required fields come before the optional fields in each event definition.
const definitions = {
  app_opened: [[], ["active_overlay_ids", "territory_level"]],
  screen_entered: [["active_overlay_ids", "reason"], ["territory_level"]],
  screen_exited: [["active_overlay_ids", "reason"], []],
  visibility_changed: [["visibility_state", "active_overlay_ids"], []],
  overlay_changed: [["overlay_id", "change", "active_overlay_ids_after", "feature_id"], ["territory_level"]],
  indicator_changed: [["indicator_id", "previous_indicator_id"], ["feature_id"]],
  territory_level_changed: [["from_level", "to_level"], ["feature_id"]],
  territory_selected: [["origin", "territory_level"], ["feature_id"]],
  investigation_year_changed: [["year"], ["feature_id"]],
  investigation_category_changed: [["category_id"], ["feature_id"]],
  communication_view_changed: [["view"], ["feature_id"]],
  local_record_cleared: [["feature_id", "resource_kind", "result_scope"], []],
  preference_changed: [["preference"], ["feature_id"]],
  action_started: [["feature_id", "action_type", "action_id", "result_scope"], ["resource_kind", "territory_level", "overlay_id"]],
  local_record_saved: [["feature_id", "resource_kind", "operation", "action_id", "result_scope", "result"], ["status_category", "territory_level", "overlay_id"]],
  local_record_save_failed: [["feature_id", "resource_kind", "operation", "action_id", "result_scope", "result"], ["status_category", "territory_level", "overlay_id"]],
  csv_import_result: [["feature_id", "action_id", "outcome", "result_scope"], ["row_count_bucket", "matched_records_bucket"]],
  source_refresh_result: [["feature_id", "trigger", "source_id", "outcome", "freshness_bucket"], ["action_id"]],
  tutorial_step_changed: [["step_id"], ["feature_id"]],
  exposure_checkpoint: [["active_overlay_ids", "visibility_state", "duration_seconds", "recent_input_bucket", "span_id"], ["unknown_duration_seconds", "known_input_seconds", "no_input_60_seconds", "no_input_120_seconds", "no_input_300_seconds"]],
} as const;
export type EventName = keyof typeof definitions;
export type EventProperties = Record<string, string | number | string[]>;
export type AnalyticsEvent = {
  event_id: string; event_name: EventName; occurred_at: string; schema_version: 1;
  app_version: string; environment: Environment; screen_id: "territorial_workspace";
  tab_id: string; properties: EventProperties;
};
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function validProperties(name: EventName, value: unknown): value is EventProperties {
  if (!Object.hasOwn(definitions, name) || !value || typeof value !== "object" || Array.isArray(value)) return false;
  const p = value as EventProperties;
  const [required, optional] = definitions[name] as readonly [readonly string[], readonly string[]];
  if (required.some((key) => !Object.hasOwn(p, key))) return false;
  for (const [key, v] of Object.entries(p)) {
    if (![...required, ...optional].includes(key)) return false;
    const rule = properties[key];
    if (Array.isArray(rule)) { if (typeof v !== "string" || !rule.includes(v)) return false; }
    else if (rule === "uuid") { if (typeof v !== "string" || !UUID.test(v)) return false; }
    else if (rule === "year") { if (typeof v !== "number" || !Number.isInteger(v) || v < 2000 || v > 2100) return false; }
    else if (rule === "seconds") { if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 86400) return false; }
    else if (rule === "overlays") {
      if (!Array.isArray(v) || v.length > 10 || new Set(v).size !== v.length || v.some((id) => !Object.hasOwn(OVERLAYS, id))) return false;
    } else return false;
  }
  if (name.startsWith("local_record_") && p.result_scope !== "browser_local") return false;
  if (name === "local_record_saved" && p.result !== "success") return false;
  if (name === "local_record_save_failed" && p.result !== "failure") return false;
  if (name === "csv_import_result" && p.result_scope !== "browser_local") return false;
  if (name === "source_refresh_result" && ((p.trigger === "manual") !== Boolean(p.action_id))) return false;
  if (name === "exposure_checkpoint" && (p.visibility_state !== "visible" || Number(p.duration_seconds) > 120
    || Number(p.known_input_seconds ?? 0) > Number(p.duration_seconds)
    || [60, 120, 300].some((threshold) => Number(p[`no_input_${threshold}_seconds`] ?? 0) > Number(p.duration_seconds)))) return false;
  return true;
}
export function validEvent(value: unknown): value is AnalyticsEvent {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const e = value as AnalyticsEvent;
  const keys = ["event_id", "event_name", "occurred_at", "schema_version", "app_version", "environment", "screen_id", "tab_id", "properties"];
  return Object.keys(e).length === keys.length && Object.keys(e).every((k) => keys.includes(k))
    && UUID.test(e.event_id) && UUID.test(e.tab_id) && e.schema_version === 1
    && typeof e.app_version === "string" && /^[a-zA-Z0-9._-]{1,64}$/.test(e.app_version)
    && ENVIRONMENTS.includes(e.environment) && e.screen_id === "territorial_workspace"
    && typeof e.occurred_at === "string" && /^\d{4}-\d{2}-\d{2}T/.test(e.occurred_at) && Number.isFinite(Date.parse(e.occurred_at))
    && validProperties(e.event_name, e.properties);
}
export function countBucket(n: number) { return n === 0 ? "zero" : n <= 10 ? "1_to_10" : n <= 100 ? "11_to_100" : n <= 1000 ? "101_to_1000" : "over_1000"; }
export function qualifiedActivity(e: Pick<AnalyticsEvent, "event_name" | "properties">) {
  return ["indicator_changed", "territory_level_changed", "territory_selected", "investigation_year_changed", "investigation_category_changed", "communication_view_changed", "action_started", "local_record_cleared", "tutorial_step_changed", "preference_changed"].includes(e.event_name)
    || (e.event_name === "overlay_changed" && e.properties.change === "open");
}
export function exposureSlice(elapsedMs: number, inputAgeMs: number | null) {
  const elapsed = Math.max(0, elapsedMs / 1000);
  const duration = elapsed <= 120 ? elapsed : 0;
  const withoutInput = (threshold: number) => inputAgeMs === null ? undefined : Math.min(duration, Math.max(0, inputAgeMs / 1000 - threshold));
  return {
    duration_seconds: duration,
    known_input_seconds: inputAgeMs === null ? 0 : duration,
    unknown_duration_seconds: elapsed > 120 ? Math.min(elapsed, 86400) : 0,
    recent_input_bucket: inputAgeMs === null ? "unknown" : inputAgeMs < 60_000 ? "under_60s" : inputAgeMs < 120_000 ? "60_to_120s" : inputAgeMs < 300_000 ? "120_to_300s" : "over_300s",
    ...(inputAgeMs === null ? {} : { no_input_60_seconds: withoutInput(60)!, no_input_120_seconds: withoutInput(120)!, no_input_300_seconds: withoutInput(300)! }),
  };
}
