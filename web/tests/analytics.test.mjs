import assert from "node:assert/strict";
import { test } from "node:test";
import { aggregateSyntheticEvents } from "../lib/analytics/aggregate.ts";
import { validateAnalyticsEvent } from "../lib/analytics/contract.ts";
import { SYNTHETIC_EVENTS } from "../lib/analytics/synthetic-fixture.ts";

test("contract rejects free text, raw input and invalid local scope", () => {
  assert.throws(() => validateAnalyticsEvent({ ...SYNTHETIC_EVENTS[0], title: "private note" }), /Campo proibido/);
  assert.throws(() => validateAnalyticsEvent({ ...SYNTHETIC_EVENTS[0], event_id: "person@example.com" }), /Identificador inválido/);
  assert.throws(() => validateAnalyticsEvent({ ...SYNTHETIC_EVENTS[6], result_scope: "institutional_workflow" }), /escopo local/);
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
  assert.equal(result.visibleMinutes, 2);
  assert.equal(result.quality.longCheckpointGaps, 1);
  assert.equal(result.quality.hiddenCheckpoints, 1);
});

test("thirty minutes of idle qualified activity starts a new session", () => {
  const event = SYNTHETIC_EVENTS[3];
  const result = aggregateSyntheticEvents([event, { ...event, event_id: "syn-later", occurred_at: "2026-10-12T09:32:00-03:00" }]);
  assert.equal(result.sessionCount, 2);
  assert.equal(result.qualifiedSessionCount, 2);
});
