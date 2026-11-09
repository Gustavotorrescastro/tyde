import { OVERLAY_FEATURES, validateAnalyticsEvent, type AnalyticsEvent } from "./contract.ts";

type EnvelopeKeys = "event_id" | "event_name" | "occurred_at" | "schema_version" | "app_version" | "environment" | "screen_id" | "tab_id";
export type QaEventInput = Pick<AnalyticsEvent, "event_name"> & Partial<Omit<AnalyticsEvent, EnvelopeKeys>>;

declare global {
  interface Window {
    /** Volatile, developer-only event stream. Never sent to a server or stored. */
    __TYDE_ANALYTICS_QA_EVENTS__?: AnalyticsEvent[];
    __TYDE_ANALYTICS_QA_ERRORS__?: string[];
  }
}

export type QaProbe = {
  enabled: boolean;
  emit: (input: QaEventInput) => void;
  actionId: () => string;
  start: () => () => void;
  setOverlays: (ids: AnalyticsEvent["active_overlay_ids"]) => void;
};

/** Explicit local QA only. No production path, network transport or persistence. */
export function createQaProbe(): QaProbe {
  const enabled = typeof window !== "undefined"
    && process.env.NODE_ENV !== "production"
    && new URLSearchParams(window.location.search).get("analytics_qa") === "1";
  const noop = () => {};
  if (!enabled) return { enabled: false, emit: noop, actionId: () => "", start: () => noop, setOverlays: noop };

  const tabId = crypto.randomUUID();
  let activeOverlays: NonNullable<AnalyticsEvent["active_overlay_ids"]> = ["priority_queue"];
  let visible = document.visibilityState === "visible";
  let lastCheckpoint = Date.now();
  let lastInput: number | null = null;
  let ended = false;
  window.__TYDE_ANALYTICS_QA_EVENTS__ = [];
  window.__TYDE_ANALYTICS_QA_ERRORS__ = [];

  const emit = (input: QaEventInput) => {
    if (ended) return;
    const { event_name, ...properties } = input;
    try {
      const event = validateAnalyticsEvent({
        event_id: crypto.randomUUID(), event_name,
        occurred_at: new Date().toISOString(), schema_version: 1,
        app_version: "v2-qa", environment: "qa", screen_id: "territorial_workspace",
        tab_id: tabId, ...properties,
      });
      window.__TYDE_ANALYTICS_QA_EVENTS__?.push(event);
    } catch (cause) {
      window.__TYDE_ANALYTICS_QA_ERRORS__?.push(cause instanceof Error ? cause.message : "Evento rejeitado");
    }
  };

  const flush = () => {
    const now = Date.now();
    const delta = now - lastCheckpoint;
    lastCheckpoint = now;
    // A suspended page can resume minutes later: never invent time across that gap.
    if (!visible || delta < 1_000 || delta > 120_000) return;
    const inputAge = lastInput === null ? null : now - lastInput;
    const recent_input_bucket = inputAge === null ? "unknown"
      : inputAge < 60_000 ? "under_60s"
        : inputAge < 120_000 ? "60_to_120s" : "over_120s";
    emit({ event_name: "exposure_checkpoint", visibility_state: "visible",
      active_overlay_ids: [...activeOverlays], duration_seconds: delta / 1000, recent_input_bucket });
  };

  const setOverlays = (ids: AnalyticsEvent["active_overlay_ids"]) => {
    const next = ids ?? [];
    if (next.length === activeOverlays.length && next.every((id) => activeOverlays.includes(id))) return;
    flush();
    const previous = activeOverlays;
    activeOverlays = [...next];
    for (const overlay_id of previous.filter((id) => !next.includes(id))) {
      emit({ event_name: "overlay_changed", overlay_id, feature_id: OVERLAY_FEATURES[overlay_id], change: "close", active_overlay_ids_after: [...next] });
    }
    for (const overlay_id of next.filter((id) => !previous.includes(id))) {
      emit({ event_name: "overlay_changed", overlay_id, feature_id: OVERLAY_FEATURES[overlay_id], change: "open", active_overlay_ids_after: [...next] });
    }
  };

  const onInput = () => { lastInput = Date.now(); };
  const onVisibility = () => {
    const nextVisible = document.visibilityState === "visible";
    if (nextVisible === visible) return;
    if (!nextVisible) flush();
    visible = nextVisible;
    lastCheckpoint = Date.now();
    emit({ event_name: "visibility_changed", visibility_state: nextVisible ? "visible" : "hidden",
      active_overlay_ids: [...activeOverlays] });
  };
  const onPageHide = () => {
    if (ended) return;
    flush();
    emit({ event_name: "screen_exited", active_overlay_ids: [...activeOverlays] });
    ended = true;
  };
  const start = () => {
    if (ended) {
      // React development Strict Mode replays effects. Keep only the live mount.
      window.__TYDE_ANALYTICS_QA_EVENTS__ = [];
      window.__TYDE_ANALYTICS_QA_ERRORS__ = [];
      ended = false;
      visible = document.visibilityState === "visible";
      lastCheckpoint = Date.now();
    }
    emit({ event_name: "app_opened" });
    emit({ event_name: "screen_entered", feature_id: "territory_map", active_overlay_ids: [...activeOverlays] });
    emit({ event_name: "visibility_changed", visibility_state: visible ? "visible" : "hidden", active_overlay_ids: [...activeOverlays] });
    for (const name of ["pointerdown", "keydown", "touchstart", "scroll"] as const) window.addEventListener(name, onInput, { passive: true, capture: true });
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    const timer = window.setInterval(flush, 60_000);
    return () => {
      window.clearInterval(timer);
      for (const name of ["pointerdown", "keydown", "touchstart", "scroll"] as const) window.removeEventListener(name, onInput, true);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      onPageHide();
    };
  };
  return { enabled: true, emit, actionId: () => crypto.randomUUID(), start, setOverlays };
}
