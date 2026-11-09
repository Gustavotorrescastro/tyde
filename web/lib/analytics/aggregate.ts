import {
  ANALYTICS_SCHEMA_VERSION, ANALYTICS_SESSION_IDLE_MS, ANALYTICS_TIME_ZONE,
  isQualifiedActivity, validateAnalyticsEvent, type AnalyticsEvent,
} from "./contract.ts";

type Interval = { start: number; end: number };
type Session = { id: string; principal: string; events: AnalyticsEvent[]; lastQualifiedAt: number | null };

export type AnalyticsSummary = {
  source: "synthetic";
  schemaVersion: number;
  timeZone: string;
  eventCount: number;
  sessionCount: number;
  qualifiedSessionCount: number;
  activeActorCount: number | null;
  activeAccountCount: number | null;
  activeDays: Array<{ week: string; days: number; actors: number | null; accounts: number | null; partial: boolean }>;
  weeklyExposure: Array<{ week: string; minutes: number; partial: boolean }>;
  accountExposure: Array<{ account: string; memberMinutes: number; clockMinutes: number }>;
  accountFunnel: { rankingAccounts: number; selectionAccounts: number; actionAccounts: number; multiMemberCompletions: number };
  visibleMinutes: number;
  visibleMinutesByScreen: Array<{ screen: string; minutes: number; checkpoints: number }>;
  overlayMinutes: Array<{ overlay: string; minutes: number }>;
  features: Array<{ feature: string; openings: number; actors: number | null; starts: number; successes: number; failures: number }>;
  journeys: Array<{ path: string; sessions: number }>;
  quality: { duplicates: number; duplicateResults: number; invalid: number; orphanResults: number; unpairedStarts: number; unknownInput: number; unknownVisibility: number; hiddenCheckpoints: number; longCheckpointGaps: number };
};

function partsInRecife(date: Date) {
  const values = new Intl.DateTimeFormat("en-US", { timeZone: ANALYTICS_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const get = (type: string) => Number(values.find((part) => part.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day") };
}

function weekAndDay(instant: number) {
  const { year, month, day } = partsInRecife(new Date(instant));
  const date = new Date(Date.UTC(year, month - 1, day));
  const weekday = date.getUTCDay();
  date.setUTCDate(date.getUTCDate() - ((weekday + 6) % 7));
  return { week: date.toISOString().slice(0, 10), day: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}` };
}

function unionMillis(intervals: Interval[]) {
  const sorted = [...intervals].sort((a, b) => a.start - b.start || a.end - b.end);
  let total = 0;
  let active: Interval | null = null;
  for (const interval of sorted) {
    if (!active) { active = { ...interval }; continue; }
    if (interval.start <= active.end) active.end = Math.max(active.end, interval.end);
    else { total += active.end - active.start; active = { ...interval }; }
  }
  return total + (active ? active.end - active.start : 0);
}

/** Deterministic, server-side aggregate for synthetic QA. No event storage or collection. */
export function aggregateSyntheticEvents(input: unknown[]): AnalyticsSummary {
  const quality = { duplicates: 0, duplicateResults: 0, invalid: 0, orphanResults: 0, unpairedStarts: 0, unknownInput: 0, unknownVisibility: 0, hiddenCheckpoints: 0, longCheckpointGaps: 0 };
  const seen = new Set<string>();
  const events: AnalyticsEvent[] = [];
  for (const item of input) {
    try {
      const event = validateAnalyticsEvent(item);
      if (event.environment !== "synthetic") throw new Error("Ambiente não sintético");
      if (seen.has(event.event_id)) { quality.duplicates++; continue; }
      seen.add(event.event_id);
      events.push(event);
    } catch { quality.invalid++; }
  }
  events.sort((a, b) => Date.parse(a.occurred_at) - Date.parse(b.occurred_at) || a.event_id.localeCompare(b.event_id));

  const sessions: Session[] = [];
  const currentSession = new Map<string, Session>();
  const actorIds = new Set<string>();
  const accountIds = new Set<string>();
  const weekDays = new Map<string, { days: Set<string>; actors: Set<string>; accounts: Set<string> }>();
  const featureMap = new Map<string, { openings: number; actors: Set<string>; starts: number; successes: number; failures: number }>();
  const startedActions = new Map<string, AnalyticsEvent>();
  const resolvedActions = new Set<string>();
  const intervalsByPrincipal = new Map<string, Interval[]>();
  const intervalsByScreen = new Map<string, Interval[]>();
  const intervalsByOverlay = new Map<string, Interval[]>();
  const weeklyIntervals = new Map<string, Map<string, Interval[]>>();
  const accountIntervals = new Map<string, Map<string, Interval[]>>();
  const accountStages = new Map<string, { stage: 0 | 1 | 2 | 3; members: Set<string> }>();
  const checkpointCount = new Map<string, number>();
  const tabVisible = new Map<string, boolean>();
  const lastCheckpoint = new Map<string, number>();
  const principal = (event: AnalyticsEvent) => event.actor_id ? `actor:${event.actor_id}` : `tab:${event.tab_id}`;
  const feature = (id: string) => {
    if (!featureMap.has(id)) featureMap.set(id, { openings: 0, actors: new Set(), starts: 0, successes: 0, failures: 0 });
    return featureMap.get(id)!;
  };
  const pushInterval = (map: Map<string, Interval[]>, key: string, interval: Interval) => map.set(key, [...(map.get(key) ?? []), interval]);

  for (const event of events) {
    const at = Date.parse(event.occurred_at);
    if (event.account_id && event.actor_id) {
      const journey = accountStages.get(event.account_id) ?? { stage: 0 as const, members: new Set<string>() };
      if (journey.stage === 0 && event.event_name === "overlay_changed" && event.overlay_id === "priority_queue" && event.change === "open") {
        journey.stage = 1;
        journey.members.add(event.actor_id);
      } else if (journey.stage === 1 && event.event_name === "territory_selected") {
        journey.stage = 2;
        journey.members.add(event.actor_id);
      } else if (journey.stage === 2 && event.event_name === "action_started") {
        journey.stage = 3;
        journey.members.add(event.actor_id);
      }
      accountStages.set(event.account_id, journey);
    }
    const group = `${event.environment}:${event.app_version}:${principal(event)}`;
    let session = currentSession.get(group);
    if (!session || (session.lastQualifiedAt !== null && at - session.lastQualifiedAt > ANALYTICS_SESSION_IDLE_MS)) {
      session = { id: `synthetic-session-${sessions.length + 1}`, principal: group, events: [], lastQualifiedAt: null };
      sessions.push(session);
      currentSession.set(group, session);
    }
    session.events.push(event);
    if (isQualifiedActivity(event)) {
      session.lastQualifiedAt = at;
      if (event.actor_id) actorIds.add(event.actor_id);
      if (event.account_id) accountIds.add(event.account_id);
      const { week, day } = weekAndDay(at);
      const bucket = weekDays.get(week) ?? { days: new Set<string>(), actors: new Set<string>(), accounts: new Set<string>() };
      bucket.days.add(day);
      if (event.actor_id) bucket.actors.add(event.actor_id);
      if (event.account_id) bucket.accounts.add(event.account_id);
      weekDays.set(week, bucket);
    }
    if (event.event_name === "visibility_changed") {
      tabVisible.set(event.tab_id, event.visibility_state === "visible");
      lastCheckpoint.delete(event.tab_id);
    }
    if (event.event_name === "overlay_changed" && event.change === "open" && event.overlay_id) {
      const entry = feature(event.overlay_id); entry.openings++;
      if (event.actor_id) entry.actors.add(event.actor_id);
    }
    if (event.event_name === "screen_entered") {
      const entry = feature(event.screen_id); entry.openings++;
      if (event.actor_id) entry.actors.add(event.actor_id);
    }
    if (event.event_name === "action_started" && event.action_id) {
      startedActions.set(event.action_id, event);
      feature(event.feature_id!).starts++;
    }
    if (["local_record_saved", "local_record_save_failed", "csv_import_result", "source_refresh_result"].includes(event.event_name) && event.action_id) {
      const start = startedActions.get(event.action_id);
      if (!start || Date.parse(start.occurred_at) > at || start.tab_id !== event.tab_id) quality.orphanResults++;
      else if (resolvedActions.has(event.action_id)) quality.duplicateResults++;
      else {
        resolvedActions.add(event.action_id);
        const entry = feature(start.feature_id!);
        if (event.result === "success" || event.outcome === "success") entry.successes++;
        else entry.failures++;
      }
    }
    if (event.event_name === "exposure_checkpoint") {
      if (tabVisible.get(event.tab_id) === false) { quality.hiddenCheckpoints++; continue; }
      if (!tabVisible.has(event.tab_id)) quality.unknownVisibility++;
      if (event.recent_input_bucket === "unknown") quality.unknownInput++;
      const previous = lastCheckpoint.get(event.tab_id);
      if (previous !== undefined && at - previous > 120_000) {
        quality.longCheckpointGaps++;
        lastCheckpoint.set(event.tab_id, at);
        continue;
      }
      lastCheckpoint.set(event.tab_id, at);
      const interval = { start: at - event.duration_seconds! * 1000, end: at };
      pushInterval(intervalsByPrincipal, principal(event), interval);
      pushInterval(intervalsByScreen, `${event.screen_id}|${principal(event)}`, interval);
      checkpointCount.set(event.screen_id, (checkpointCount.get(event.screen_id) ?? 0) + 1);
      for (const overlay of event.active_overlay_ids ?? []) pushInterval(intervalsByOverlay, `${overlay}|${principal(event)}`, interval);
      if (event.actor_id && event.account_id) {
        const members = accountIntervals.get(event.account_id) ?? new Map<string, Interval[]>();
        pushInterval(members, event.actor_id, interval);
        accountIntervals.set(event.account_id, members);
      }
      let cursor = interval.start;
      while (cursor < interval.end) {
        const { week } = weekAndDay(cursor);
        // America/Recife is UTC−03:00 for the proposed 2026 pilot window.
        const nextMonday = Date.parse(`${week}T03:00:00Z`) + 7 * 86_400_000;
        const piece = { start: cursor, end: Math.min(interval.end, nextMonday) };
        const principals = weeklyIntervals.get(week) ?? new Map<string, Interval[]>();
        pushInterval(principals, principal(event), piece);
        weeklyIntervals.set(week, principals);
        cursor = piece.end;
      }
    }
  }
  quality.unpairedStarts = [...startedActions.keys()].filter((id) => !resolvedActions.has(id)).length;
  const visibleMinutes = [...intervalsByPrincipal.values()].reduce((sum, intervals) => sum + unionMillis(intervals), 0) / 60_000;
  const pathCounts = new Map<string, number>();
  for (const session of sessions) {
    if (session.lastQualifiedAt === null) continue;
    const path = session.events.filter((event) => !["exposure_checkpoint", "visibility_changed", "screen_exited"].includes(event.event_name))
      .map((event) => event.event_name === "overlay_changed" ? `${event.change}:${event.overlay_id}` : event.event_name).join(" → ");
    pathCounts.set(path, (pathCounts.get(path) ?? 0) + 1);
  }
  return {
    source: "synthetic", schemaVersion: ANALYTICS_SCHEMA_VERSION, timeZone: ANALYTICS_TIME_ZONE,
    eventCount: events.length, sessionCount: sessions.length,
    qualifiedSessionCount: sessions.filter((session) => session.lastQualifiedAt !== null).length,
    activeActorCount: actorIds.size ? actorIds.size : null, activeAccountCount: accountIds.size ? accountIds.size : null,
    activeDays: [...weekDays].map(([week, value]) => ({ week, days: value.days.size, actors: value.actors.size || null,
      accounts: value.accounts.size || null, partial: true })), // Fixture has no coverage window; never infer completeness from event timestamps.
    weeklyExposure: [...weeklyIntervals].map(([week, principals]) => ({ week,
      minutes: [...principals.values()].reduce((sum, intervals) => sum + unionMillis(intervals), 0) / 60_000, partial: true })).sort((a, b) => a.week.localeCompare(b.week)),
    accountExposure: [...accountIntervals].map(([account, members]) => ({ account,
      memberMinutes: [...members.values()].reduce((sum, intervals) => sum + unionMillis(intervals), 0) / 60_000,
      clockMinutes: unionMillis([...members.values()].flat()) / 60_000 })),
    accountFunnel: {
      rankingAccounts: [...accountStages.values()].filter((row) => row.stage >= 1).length,
      selectionAccounts: [...accountStages.values()].filter((row) => row.stage >= 2).length,
      actionAccounts: [...accountStages.values()].filter((row) => row.stage >= 3).length,
      multiMemberCompletions: [...accountStages.values()].filter((row) => row.stage === 3 && row.members.size > 1).length,
    },
    visibleMinutes,
    visibleMinutesByScreen: [...new Set([...intervalsByScreen.keys()].map((key) => key.split("|")[0]))].map((screen) => ({ screen,
      minutes: [...intervalsByScreen].filter(([key]) => key.startsWith(`${screen}|`)).reduce((sum, [, intervals]) => sum + unionMillis(intervals), 0) / 60_000,
      checkpoints: checkpointCount.get(screen) ?? 0 })),
    overlayMinutes: [...new Set([...intervalsByOverlay.keys()].map((key) => key.split("|")[0]))].map((overlay) => ({ overlay,
      minutes: [...intervalsByOverlay].filter(([key]) => key.startsWith(`${overlay}|`)).reduce((sum, [, intervals]) => sum + unionMillis(intervals), 0) / 60_000 })),
    features: [...featureMap].map(([id, value]) => ({ feature: id, openings: value.openings,
      actors: actorIds.size ? value.actors.size : null, starts: value.starts, successes: value.successes, failures: value.failures })),
    journeys: [...pathCounts].map(([path, count]) => ({ path, sessions: count })).sort((a, b) => b.sessions - a.sessions),
    quality,
  };
}
