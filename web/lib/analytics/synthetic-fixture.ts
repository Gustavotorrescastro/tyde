import { type AnalyticsEvent } from "./contract.ts";

const base = {
  schema_version: 1, environment: "synthetic", app_version: "v2-synthetic",
  screen_id: "territorial_workspace",
} as const;

/** Artificial QA input; the IDs do not refer to Tyde users, territories or accounts. */
export const SYNTHETIC_EVENTS: AnalyticsEvent[] = [
  { ...base, event_id: "syn-01", event_name: "screen_entered", occurred_at: "2026-10-12T09:00:00-03:00", tab_id: "tab-a", actor_id: "actor-a", account_id: "account-x" },
  { ...base, event_id: "syn-02", event_name: "visibility_changed", occurred_at: "2026-10-12T09:00:00-03:00", tab_id: "tab-a", actor_id: "actor-a", account_id: "account-x", visibility_state: "visible", active_overlay_ids: [] },
  { ...base, event_id: "syn-03", event_name: "overlay_changed", occurred_at: "2026-10-12T09:01:00-03:00", tab_id: "tab-a", actor_id: "actor-a", account_id: "account-x", overlay_id: "priority_queue", change: "open", active_overlay_ids_after: ["priority_queue"] },
  { ...base, event_id: "syn-04", event_name: "territory_selected", occurred_at: "2026-10-12T09:01:15-03:00", tab_id: "tab-a", actor_id: "actor-a", account_id: "account-x", origin: "ranking", territory_level: "neighborhood", rank_bucket: "top_20" },
  { ...base, event_id: "syn-05", event_name: "overlay_changed", occurred_at: "2026-10-12T09:01:30-03:00", tab_id: "tab-a", actor_id: "actor-a", account_id: "account-x", overlay_id: "territorial_actions", change: "open", active_overlay_ids_after: ["priority_queue", "territorial_actions"] },
  { ...base, event_id: "syn-06", event_name: "action_started", occurred_at: "2026-10-12T09:01:45-03:00", tab_id: "tab-a", actor_id: "actor-a", account_id: "account-x", action_id: "action-a", action_type: "status_update", feature_id: "territorial_actions", result_scope: "browser_local" },
  { ...base, event_id: "syn-07", event_name: "local_record_saved", occurred_at: "2026-10-12T09:02:00-03:00", tab_id: "tab-a", actor_id: "actor-a", account_id: "account-x", action_id: "action-a", feature_id: "territorial_actions", resource_kind: "action", operation: "status_update", result_scope: "browser_local", result: "success" },
  { ...base, event_id: "syn-08", event_name: "exposure_checkpoint", occurred_at: "2026-10-12T09:03:00-03:00", tab_id: "tab-a", actor_id: "actor-a", account_id: "account-x", visibility_state: "visible", active_overlay_ids: ["priority_queue", "territorial_actions"], duration_seconds: 60, recent_input_bucket: "60_to_120s" },
  { ...base, event_id: "syn-09", event_name: "screen_entered", occurred_at: "2026-10-12T09:02:00-03:00", tab_id: "tab-b", actor_id: "actor-a", account_id: "account-x" },
  { ...base, event_id: "syn-10", event_name: "exposure_checkpoint", occurred_at: "2026-10-12T09:03:00-03:00", tab_id: "tab-b", actor_id: "actor-a", account_id: "account-x", visibility_state: "visible", active_overlay_ids: [], duration_seconds: 60, recent_input_bucket: "unknown" },
  { ...base, event_id: "syn-11", event_name: "visibility_changed", occurred_at: "2026-10-12T09:03:10-03:00", tab_id: "tab-a", actor_id: "actor-a", account_id: "account-x", visibility_state: "hidden", active_overlay_ids: ["priority_queue", "territorial_actions"] },
  { ...base, event_id: "syn-12", event_name: "screen_entered", occurred_at: "2026-10-12T09:05:00-03:00", tab_id: "tab-c", actor_id: "actor-b", account_id: "account-x" },
  { ...base, event_id: "syn-13", event_name: "action_started", occurred_at: "2026-10-12T09:06:00-03:00", tab_id: "tab-c", actor_id: "actor-b", account_id: "account-x", action_id: "action-b", action_type: "import_csv", feature_id: "district_investigation", result_scope: "browser_local" },
  { ...base, event_id: "syn-14", event_name: "csv_import_result", occurred_at: "2026-10-12T09:06:30-03:00", tab_id: "tab-c", actor_id: "actor-b", account_id: "account-x", action_id: "action-b", outcome: "invalid", row_count_bucket: "1_99", matched_records_bucket: "zero", result_scope: "browser_local" },
  { ...base, event_id: "syn-15", event_name: "exposure_checkpoint", occurred_at: "2026-10-12T09:07:00-03:00", tab_id: "tab-c", actor_id: "actor-b", account_id: "account-x", visibility_state: "visible", active_overlay_ids: ["district_investigation"], duration_seconds: 60, recent_input_bucket: "under_60s" },
];
