import assert from "node:assert/strict";
import test from "node:test";
import { isRecentObservation, latestSedecResource, recifeTimestamp } from "../lib/source-health.js";

test("uses the newest SEDEC requests resource and exposes its stale record date", () => {
  const resources = [
    { id: "old", name: "Sedec Solicitações Tempo Real", created: "2026-03-04T11:12:34" },
    { id: "other", name: "SEDEC Vistorias Tempo Real", created: "2026-03-08T01:17:43" },
    { id: "new", name: "Sedec Solicitações Tempo Real", created: "2026-03-07T01:17:21" },
  ];
  assert.equal(latestSedecResource(resources).id, "new");
  const observedAt = recifeTimestamp("2023-03-29 09:53:00");
  assert.equal(observedAt, "2023-03-29T09:53:00-03:00");
  assert.equal(isRecentObservation(observedAt, 24 * 60 * 60_000, Date.parse("2026-10-21T18:00:00Z")), false);
});

test("recent APAC readings are accepted and future readings are rejected", () => {
  const now = Date.parse("2026-10-21T18:00:00Z");
  assert.equal(isRecentObservation(recifeTimestamp("2026-10-21 14:15:00"), 3 * 60 * 60_000, now), true);
  assert.equal(isRecentObservation(recifeTimestamp("2026-10-21 10:15:00"), 3 * 60 * 60_000, now), false);
  assert.equal(isRecentObservation(recifeTimestamp("2026-10-21 16:00:00"), 3 * 60 * 60_000, now), false);
});
