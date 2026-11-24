import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { exposureSlice, qualifiedActivity, validEvent, validProperties } from '../lib/analytics/contract.ts';
import { ingest, publicConfig } from '../lib/analytics/ingestion.ts';
import { analyzeAnalytics, sessionize, splitWeeks, unionSeconds } from '../lib/analytics/report.ts';

const tab = randomUUID();
const event = (name, properties = {}, minutes = 0, extra = {}) => ({ event_id: randomUUID(), event_name: name, schema_version: 1,
  app_version: 'v2-test', environment: 'synthetic', occurred_at: new Date(Date.parse('2026-11-16T12:00:00Z') + minutes * 60_000).toISOString(),
  screen_id: 'territorial_workspace', tab_id: tab, properties, ...extra });
const options = { from: '2026-11-16T03:00:00Z', to: '2026-11-23T03:00:00Z', environment: 'synthetic' };
const settings = { enabled: 'true', url: 'https://test.supabase.co', secret: 'sb_secret_test', environment: 'test', version: 'v2-server' };
const req = (events, headers = {}) => new Request('https://tyde.test/api/analytics/events', { method: 'POST', headers: { origin: 'https://tyde.test', 'content-type': 'application/json', ...headers }, body: JSON.stringify({ events }) });

test('allowlist blocks personal data, arbitrary properties, unknown enums and identity injection', () => {
  const base = event('territory_selected', { origin: 'ranking', territory_level: 'district' });
  assert.equal(validEvent(base), true);
  for (const key of ['name', 'email', 'query', 'selectedCode', 'account_id', 'actor_id', 'url', 'selector', 'coordinates']) {
    assert.equal(validEvent({ ...base, properties: { ...base.properties, [key]: 'private' } }), false);
    assert.equal(validEvent({ ...base, [key]: 'private' }), false);
  }
  assert.equal(validProperties('indicator_changed', { indicator_id: 'private', previous_indicator_id: 'priority' }), false);
  assert.equal(validProperties('__proto__', {}), false);
  assert.equal(validEvent({ ...base, properties: [] }), false);
});
test('exposure checkpoints never qualify as weekly activity; openings do, closes do not', () => {
  assert.equal(qualifiedActivity(event('app_opened')), false);
  assert.equal(qualifiedActivity(event('exposure_checkpoint')), false);
  assert.equal(qualifiedActivity(event('overlay_changed', { change: 'open' })), true);
  assert.equal(qualifiedActivity(event('overlay_changed', { change: 'close' })), false);
  assert.equal(qualifiedActivity(event('source_refresh_result', { trigger: 'manual' })), false);
});
test('exposure uses bounded observed intervals and input sensitivity without raw inputs', () => {
  assert.equal(exposureSlice(60_000, null).duration_seconds, 60);
  assert.equal(exposureSlice(180_000, 400_000).duration_seconds, 0);
  assert.equal(exposureSlice(180_000, null).unknown_duration_seconds, 180);
  assert.equal(exposureSlice(-1000, null).duration_seconds, 0);
  assert.deepEqual(exposureSlice(60_000, 150_000), { duration_seconds: 60, known_input_seconds: 60, unknown_duration_seconds: 0,
    recent_input_bucket: '120_to_300s', no_input_60_seconds: 60, no_input_120_seconds: 30, no_input_300_seconds: 0 });
});
test('sessions use qualified activity, 30 minute gaps and separate tabs', () => {
  const activity = (minute, extra) => event('territory_selected', { origin: 'map', territory_level: 'district' }, minute, extra);
  const events = [event('screen_entered', { active_overlay_ids: [], reason: 'mount' }), activity(1), activity(30),
    event('visibility_changed', { visibility_state: 'visible', active_overlay_ids: [] }, 60), activity(61), activity(62, { tab_id: randomUUID() })];
  const result = sessionize(events.reverse());
  assert.equal(result[0].session_id, result[2].session_id);
  assert.equal(result[2].session_id, result[3].session_id);
  assert.notEqual(result[3].session_id, result[4].session_id);
  assert.notEqual(result[4].session_id, result[5].session_id);
});
test('week boundaries in America/Recife split Sunday/Monday exactly; interval union avoids overlap', () => {
  const parts = splitWeeks(Date.parse('2026-11-16T02:59:30Z'), Date.parse('2026-11-16T03:00:30Z'));
  assert.deepEqual(parts.map((p) => (p.end - p.start) / 1000), [30, 30]);
  assert.equal(unionSeconds([[0, 60000], [30000, 90000]]), 90);
});
test('report reconciles overlays without adding workspace and overlay duration; unknown gaps stay unknown', () => {
  const exposure = (minute, overlays, ms = 60000) => event('exposure_checkpoint', { active_overlay_ids: overlays, visibility_state: 'visible', span_id: randomUUID(), ...exposureSlice(ms, null) }, minute);
  const result = analyzeAnalytics([exposure(1, ['priority_queue']), exposure(12, ['territorial_actions']), exposure(15, [], 180000)], options);
  assert.equal(result.weeks[0].observed_tab_seconds, 120);
  assert.deepEqual(result.weeks[0].overlay_context_seconds, { priority_queue: 60, territorial_actions: 60 });
  assert.equal(result.qa.unknown_exposure_seconds, 180);
  assert.equal(result.people.status, 'unavailable');
  assert.equal(result.weeks[0].active_tabs, 0);
});
test('two anonymous tabs represent 120 tab seconds and never person minutes', () => {
  const p = { active_overlay_ids: [], visibility_state: 'visible', span_id: randomUUID(), ...exposureSlice(60000, 0) };
  const result = analyzeAnalytics([event('exposure_checkpoint', p, 1), event('exposure_checkpoint', p, 1, { tab_id: randomUUID() })], options);
  assert.equal(result.weeks[0].observed_tab_seconds, 120);
  assert.equal(result.people.status, 'unavailable');
});
test('operation rates deduplicate IDs, reject orphan/mismatched results and keep pending starts', () => {
  const id = randomUUID(); const other = randomUUID();
  const start = event('action_started', { feature_id: 'territorial_actions', action_type: 'create', action_id: id, resource_kind: 'action', result_scope: 'browser_local' });
  const result = event('local_record_saved', { feature_id: 'territorial_actions', operation: 'create', resource_kind: 'action', action_id: id, result_scope: 'browser_local', result: 'success' }, 1);
  const data = [start, result, result, { ...result, event_id: randomUUID(), properties: { ...result.properties, action_id: other } }];
  const report = analyzeAnalytics(data, options);
  assert.equal(report.qa.duplicates, 1); assert.equal(report.qa.orphan_results, 1);
  assert.equal(report.operations['territorial_actions:create:browser_local'].success_rate, 1);
  assert.equal(report.weeks[0].qualified_events, 1);
  assert.equal(analyzeAnalytics([], options).data_status, 'not_measured');
});
test('manual refresh results count once per attempt despite multiple sources', () => {
  const id = randomUUID();
  const start = event('action_started', { feature_id: 'data_sources', action_type: 'source_refresh', action_id: id, result_scope: 'source_check' });
  const result = (source) => event('source_refresh_result', { feature_id: 'data_sources', action_id: id, trigger: 'manual', source_id: source, outcome: 'success', freshness_bucket: 'unknown' }, 1);
  const report = analyzeAnalytics([start, result('rainfall'), result('sanitation'), result('all')], options);
  assert.equal(report.operations['data_sources:source_refresh:source_check'].success, 1);
  assert.equal(report.weeks[0].qualified_events, 1);
});
test('ingestion stays disabled without explicit configuration', async () => {
  assert.equal(publicConfig({}).enabled, false);
  assert.equal(publicConfig({ ...settings, url: 'http://test.supabase.co' }).enabled, false);
  assert.equal((await ingest(req([]), {}, () => { throw new Error('must not send'); })).status, 503);
});
test('ingestion rejects cross-origin, oversized and contaminated batches before writing', async () => {
  const e = event('app_opened', {}, 0, { occurred_at: new Date().toISOString() });
  let calls = 0; const send = async () => { calls++; return new Response(null, { status: 201 }); };
  assert.equal((await ingest(req([e], { origin: 'https://evil.test' }), settings, send)).status, 403);
  assert.equal((await ingest(req([e], { 'content-length': '65000' }), settings, send)).status, 413);
  assert.equal((await ingest(req([e, { ...e, properties: { email: 'secret' } }]), settings, send)).status, 400);
  assert.equal((await ingest(req(Array(26).fill(e)), settings, send)).status, 400);
  assert.equal(calls, 0);
});
test('server owns environment/version/time, preserves IDs and upserts with ignore-duplicates', async () => {
  const e = event('app_opened', {}, 0, { occurred_at: new Date().toISOString() }); let saved;
  const response = await ingest(req([e, e]), settings, async (url, init) => {
    assert.ok(url.endsWith('?on_conflict=event_id'));
    assert.equal(init.headers.apikey, settings.secret);
    assert.match(init.headers.Prefer, /ignore-duplicates/);
    saved = JSON.parse(init.body); return new Response(null, { status: 201 });
  });
  assert.equal(response.status, 200); assert.equal(saved.length, 1);
  assert.equal(saved[0].event_id, e.event_id); assert.equal(saved[0].environment, 'test');
  assert.equal(saved[0].app_version, 'v2-server'); assert.ok(saved[0].received_at);
});
test('storage failure is not acknowledged; retry can reuse the event ID', async () => {
  const e = event('app_opened', {}, 0, { occurred_at: new Date().toISOString() });
  assert.equal((await ingest(req([e]), settings, async () => new Response(null, { status: 503 }))).status, 503);
});
