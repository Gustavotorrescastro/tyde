"use client";
import { exposureSlice, OVERLAYS, validProperties, type AnalyticsEvent, type Environment, type EventName, type EventProperties, type OverlayId } from "./contract.ts";

type Context = { overlays: OverlayId[]; territoryLevel: "district" | "neighborhood" };
type Config = { enabled: boolean; environment: Environment; app_version: string };
let config: Config | null = null;
let tabId = "";
let active = false;
let queue: AnalyticsEvent[] = [];
let pending = false;
let failures = 0;
let retryAfter = 0;
let context: Context = { overlays: [], territoryLevel: "district" };
let checkpointAt: number | null = null;
let lastInput: number | null = null;
let spanId = "";
let inputSegmentAt: number | null = null;
let quietSeconds = { no_input_60_seconds: 0, no_input_120_seconds: 0, no_input_300_seconds: 0 };
let inputObserved = false;
let knownInputSeconds = 0;

export function track(name: EventName, properties: EventProperties = {}) {
  if (!active || !config?.enabled || !validProperties(name, properties)) return;
  queue.push({ event_id: crypto.randomUUID(), event_name: name, occurred_at: new Date().toISOString(),
    schema_version: 1, app_version: config.app_version, environment: config.environment,
    screen_id: "territorial_workspace", tab_id: tabId, properties });
  // Bounded, memory-only queue. Unacknowledged events keep their IDs on retries.
  if (queue.length > 200) queue.shift();
  if (queue.length >= 25) void flush();
}
export async function flush() {
  if (pending || !queue.length || Date.now() < retryAfter) return;
  pending = true;
  const batch = queue.slice(0, 25);
  try {
    const response = await fetch("/api/analytics/events", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ events: batch }), keepalive: true, signal: AbortSignal.timeout(8_000) });
    if (!response.ok) {
      if (response.status === 400 || response.status === 413) queue = queue.filter((e) => !batch.includes(e));
      throw new Error("collection unavailable");
    }
    queue = queue.filter((e) => !batch.includes(e)); failures = 0; retryAfter = 0;
  } catch { retryAfter = Date.now() + Math.min(60_000, 2_000 * 2 ** Math.min(++failures, 5)); }
  finally { pending = false; }
}
export function startAction(feature: string, actionType: string, scope = "browser_local", extra: EventProperties = {}) {
  const id = crypto.randomUUID();
  track("action_started", { feature_id: feature, action_type: actionType, action_id: id, result_scope: scope, ...extra });
  return id;
}
export function recordLocalResult(id: string, feature: string, resource: string, operation: string, success: boolean, extra: EventProperties = {}) {
  track(success ? "local_record_saved" : "local_record_save_failed", {
    action_id: id, feature_id: feature, resource_kind: resource, operation,
    result_scope: "browser_local", result: success ? "success" : "failure", ...extra,
  });
}
function checkpoint() {
  if (checkpointAt === null) return;
  const now = performance.now();
  const slice = exposureSlice(now - checkpointAt, lastInput === null ? null : now - lastInput);
  accumulateInput(now);
  // Sum silent portions before and after inputs locally, without transmitting inputs.
  const quiet = inputObserved && slice.duration_seconds > 0 ? { ...quietSeconds, known_input_seconds: knownInputSeconds } : {};
  if (slice.duration_seconds > 0 || slice.unknown_duration_seconds > 0) track("exposure_checkpoint", {
    ...slice, ...quiet, active_overlay_ids: [...context.overlays], visibility_state: "visible", span_id: spanId,
  });
  checkpointAt = now;
  quietSeconds = { no_input_60_seconds: 0, no_input_120_seconds: 0, no_input_300_seconds: 0 };
  inputObserved = false;
  knownInputSeconds = 0;
}
function accumulateInput(now: number) {
  if (inputSegmentAt === null) return;
  if (lastInput !== null) {
    const slice = exposureSlice(Math.min(120_000, now - inputSegmentAt), now - lastInput);
    quietSeconds.no_input_60_seconds += slice.no_input_60_seconds ?? 0;
    quietSeconds.no_input_120_seconds += slice.no_input_120_seconds ?? 0;
    quietSeconds.no_input_300_seconds += slice.no_input_300_seconds ?? 0;
    inputObserved = true;
    knownInputSeconds += Math.max(0, now - inputSegmentAt) / 1000;
  }
  inputSegmentAt = now;
}
function resumeExposure() { checkpointAt = performance.now(); inputSegmentAt = checkpointAt; spanId = crypto.randomUUID(); }
export function updateAnalyticsContext(next: Context) {
  if (!active) { context = next; return; }
  const before = context.overlays;
  const changed = before.join() !== next.overlays.join();
  if (changed) checkpoint();
  context = next;
  if (changed) {
    for (const id of before.filter((id) => !next.overlays.includes(id))) track("overlay_changed", {
      overlay_id: id, feature_id: OVERLAYS[id], change: "close", active_overlay_ids_after: [...next.overlays], territory_level: next.territoryLevel,
    });
    for (const id of next.overlays.filter((id) => !before.includes(id))) track("overlay_changed", {
      overlay_id: id, feature_id: OVERLAYS[id], change: "open", active_overlay_ids_after: [...next.overlays], territory_level: next.territoryLevel,
    });
    if (checkpointAt !== null) resumeExposure();
  }
}
export function mountAnalytics(initial: Context) {
  let disposed = false;
  let cleanup = () => {};
  context = initial;
  void (async () => {
    try {
      const response = await fetch("/api/analytics/config", { cache: "no-store", signal: AbortSignal.timeout(5_000) });
      if (!response.ok) return;
      const value = await response.json() as Config;
      if (disposed || !value.enabled) return;
      config = value; tabId ||= crypto.randomUUID(); active = true;
      let entered = false;
      const enter = (reason: string) => {
        if (entered) return;
        entered = true;
        track("app_opened", { active_overlay_ids: [...context.overlays], territory_level: context.territoryLevel });
        track("screen_entered", { reason, active_overlay_ids: [...context.overlays], territory_level: context.territoryLevel });
      };
      const visibility = () => {
        checkpoint(); checkpointAt = null; inputSegmentAt = null;
        track("visibility_changed", { visibility_state: document.visibilityState === "visible" ? "visible" : "hidden", active_overlay_ids: [...context.overlays] });
        if (document.visibilityState === "visible") { enter("resume"); resumeExposure(); }
        void flush();
      };
      const pagehide = () => {
        checkpoint(); checkpointAt = null; inputSegmentAt = null;
        if (entered) track("screen_exited", { reason: "pagehide", active_overlay_ids: [...context.overlays] });
        entered = false; void flush();
      };
      const pageshow = () => { if (document.visibilityState === "visible" && !entered) { enter("resume"); resumeExposure(); } };
      const input = () => { const now = performance.now(); if (document.visibilityState === "visible") accumulateInput(now); lastInput = now; };
      const inputs = ["pointerdown", "keydown", "touchstart", "scroll"];
      inputs.forEach((name) => document.addEventListener(name, input, { passive: true, capture: true }));
      document.addEventListener("visibilitychange", visibility);
      window.addEventListener("pagehide", pagehide);
      window.addEventListener("pageshow", pageshow);
      if (document.visibilityState === "visible") { enter("mount"); resumeExposure(); }
      const timer = window.setInterval(() => { if (document.visibilityState === "visible") checkpoint(); }, 60_000);
      const transport = window.setInterval(() => { void flush(); }, 5_000);
      void flush();
      cleanup = () => {
        checkpoint(); checkpointAt = null; inputSegmentAt = null;
        if (entered) track("screen_exited", { reason: "unmount", active_overlay_ids: [...context.overlays] });
        active = false; void flush(); lastInput = null;
        clearInterval(timer); clearInterval(transport);
        inputs.forEach((name) => document.removeEventListener(name, input, true));
        document.removeEventListener("visibilitychange", visibility);
        window.removeEventListener("pagehide", pagehide); window.removeEventListener("pageshow", pageshow);
      };
    } catch { /* Analytics never interrupts the workspace. */ }
  })();
  return () => { disposed = true; cleanup(); };
}
