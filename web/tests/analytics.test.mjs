import assert from "node:assert/strict";
import { test } from "node:test";
import { aggregateSyntheticEvents } from "../lib/analytics/aggregate.ts";
import { validateAnalyticsEvent } from "../lib/analytics/contract.ts";
import { SYNTHETIC_EVENTS } from "../lib/analytics/synthetic-fixture.ts";

test("contract rejects free text, raw input and invalid local scope", () => {
  assert.throws(() => validateAnalyticsEvent({ ...SYNTHETIC_EVENTS[0], title: "private note" }), /Campo proibido/);
  assert.throws(() => validateAnalyticsEvent({ ...SYNTHETIC_EVENTS[0], event_id: "person@example.com" }), /Identificador inválido/);
  assert.throws(() => validateAnalyticsEvent({ ...SYNTHETIC_EVENTS[6], result_scope: "institutional_workflow" }), /escopo local/);
  assert.throws(() => validateAnalyticsEvent({ ...SYNTHETIC_EVENTS[6], result: "failure" }), /inconsistente/);
});

test("synthetic reconciliation keeps actor, account, tab and result distinct", () => {
  const result = aggregateSyntheticEvents([...SYNTHETIC_EVENTS, SYNTHETIC_EVENTS[7]]);
  assert.equal(result.eventCount, SYNTHETIC_EVENTS.length);
  assert.equal(result.quality.duplicates, 1);
  assert.equal(result.activeActorCount, 2);
  assert.equal(result.activeAccountCount, 1);
  assert.equal(result.qualifiedSessionCount, 2);
  assert.equal(result.visibleMinutes, 2); // Actor A's concurrent tabs share one minute.
  assert.equal(result.visibleMinutesByScreen[0].minutes, 2);
  assert.equal(result.features.find((row) => row.feature === "territorial_actions")?.successes, 1);
  assert.equal(result.features.find((row) => row.feature === "district_investigation")?.failures, 1);
  assert.equal(result.quality.orphanResults, 0);
  assert.equal(result.quality.unknownInput, 1);
});

test("missing checkpoints are not interpolated and hidden spans are excluded", () => {
  const checkpoint = SYNTHETIC_EVENTS[7];
  const result = aggregateSyntheticEvents([
    SYNTHETIC_EVENTS[0], SYNTHETIC_EVENTS[1], checkpoint,
    { ...checkpoint, event_id: "syn-gap", occurred_at: "2026-10-12T09:06:00-03:00" },
    { ...checkpoint, event_id: "syn-hidden", occurred_at: "2026-10-12T09:07:00-03:00" },
    { ...SYNTHETIC_EVENTS[10], event_id: "syn-hide", occurred_at: "2026-10-12T09:06:30-03:00" },
  ]);
  assert.equal(result.visibleMinutes, 1);
  assert.equal(result.quality.longCheckpointGaps, 1);
  assert.equal(result.quality.hiddenCheckpoints, 1);
});

test("thirty minutes of idle qualified activity starts a new session", () => {
  const event = SYNTHETIC_EVENTS[3];
  const result = aggregateSyntheticEvents([event, { ...event, event_id: "syn-later", occurred_at: "2026-10-12T09:32:00-03:00" }]);
  assert.equal(result.sessionCount, 2);
  assert.equal(result.qualifiedSessionCount, 2);
});

test("overlay context does not double screen time", () => {
  const base = SYNTHETIC_EVENTS[7];
  const result = aggregateSyntheticEvents([
    { ...SYNTHETIC_EVENTS[1], event_id: "overlay-visible", occurred_at: "2026-10-12T09:00:00-03:00" },
    { ...base, event_id: "queue-minute", occurred_at: "2026-10-12T09:01:00-03:00", active_overlay_ids: ["priority_queue"] },
    { ...base, event_id: "actions-minute", occurred_at: "2026-10-12T09:02:00-03:00", active_overlay_ids: ["territorial_actions"] },
  ]);
  assert.equal(result.visibleMinutes, 2);
  assert.equal(result.overlayMinutes.find((row) => row.overlay === "priority_queue")?.minutes, 1);
  assert.equal(result.overlayMinutes.find((row) => row.overlay === "territorial_actions")?.minutes, 1);
});

test("hidden time is excluded, and visible resume starts a new observed span", () => {
  const checkpoint = SYNTHETIC_EVENTS[7];
  const visible = SYNTHETIC_EVENTS[1];
  const result = aggregateSyntheticEvents([
    visible,
    { ...checkpoint, event_id: "before-hidden", occurred_at: "2026-10-12T09:01:00-03:00" },
    { ...visible, event_id: "hide", occurred_at: "2026-10-12T09:01:00-03:00", visibility_state: "hidden" },
    { ...visible, event_id: "show", occurred_at: "2026-10-12T09:11:00-03:00", visibility_state: "visible" },
    { ...checkpoint, event_id: "after-hidden", occurred_at: "2026-10-12T09:12:00-03:00" },
  ]);
  assert.equal(result.visibleMinutes, 2);
  assert.equal(result.quality.longCheckpointGaps, 0);
});

test("exposure crossing local Monday is split between partial weeks", () => {
  const checkpoint = SYNTHETIC_EVENTS[7];
  const result = aggregateSyntheticEvents([{
    ...checkpoint, event_id: "week-crossing", occurred_at: "2026-10-12T00:00:30-03:00",
  }]);
  assert.deepEqual(result.weeklyExposure.map(({ week, minutes, partial }) => ({ week, minutes, partial })), [
    { week: "2026-10-05", minutes: 0.5, partial: true },
    { week: "2026-10-12", minutes: 0.5, partial: true },
  ]);
});

test("separate actors share account clock time without becoming one journey", () => {
  const checkpoint = SYNTHETIC_EVENTS[7];
  const result = aggregateSyntheticEvents([
    { ...SYNTHETIC_EVENTS[3], event_id: "actor-one", tab_id: "tab-one", actor_id: "actor-one" },
    { ...SYNTHETIC_EVENTS[3], event_id: "actor-two", tab_id: "tab-two", actor_id: "actor-two" },
    { ...checkpoint, event_id: "member-one", tab_id: "tab-one", actor_id: "actor-one" },
    { ...checkpoint, event_id: "member-two", tab_id: "tab-two", actor_id: "actor-two" },
  ]);
  assert.equal(result.sessionCount, 2);
  assert.equal(result.activeAccountCount, 1);
  assert.equal(result.accountExposure[0].memberMinutes, 2);
  assert.equal(result.accountExposure[0].clockMinutes, 1);
});

test("duplicate results and orphan actions never increase technical success", () => {
  const start = SYNTHETIC_EVENTS[5];
  const success = SYNTHETIC_EVENTS[6];
  const result = aggregateSyntheticEvents([
    start, success,
    { ...success, event_id: "repeat-other-id" },
    { ...success, event_id: "orphan", action_id: "missing-action" },
  ]);
  assert.equal(result.features.find((row) => row.feature === "territorial_actions")?.successes, 1);
  assert.equal(result.quality.duplicateResults, 1);
  assert.equal(result.quality.orphanResults, 1);
});

test("anonymous tabs are sessions, not people or accounts", () => {
  const qualified = SYNTHETIC_EVENTS[3];
  const result = aggregateSyntheticEvents([
    { ...qualified, event_id: "anonymous-a", tab_id: "anonymous-a", actor_id: undefined, account_id: undefined },
    { ...qualified, event_id: "anonymous-b", tab_id: "anonymous-b", actor_id: undefined, account_id: undefined },
  ]);
  assert.equal(result.sessionCount, 2);
  assert.equal(result.activeActorCount, null);
  assert.equal(result.activeAccountCount, null);
});

test("account funnel can be completed by different members without merging their paths", () => {
  const ranking = SYNTHETIC_EVENTS[2];
  const selection = SYNTHETIC_EVENTS[3];
  const action = SYNTHETIC_EVENTS[5];
  const result = aggregateSyntheticEvents([
    { ...ranking, event_id: "collective-ranking", actor_id: "member-one", tab_id: "member-tab-one" },
    { ...selection, event_id: "collective-selection", actor_id: "member-two", tab_id: "member-tab-two" },
    { ...action, event_id: "collective-action", actor_id: "member-two", tab_id: "member-tab-two" },
  ]);
  assert.deepEqual(result.accountFunnel, { rankingAccounts: 1, selectionAccounts: 1, actionAccounts: 1, multiMemberCompletions: 1 });
  assert.equal(result.qualifiedSessionCount, 2);
  assert.equal(result.journeys.length, 2);
});
