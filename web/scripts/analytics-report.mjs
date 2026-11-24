import { readFile, writeFile } from 'node:fs/promises';
import { analyzeAnalytics } from '../lib/analytics/report.ts';

const args = process.argv.slice(2);
const arg = (name) => args[args.indexOf(`--${name}`) + 1];
const get = (name) => args.includes(`--${name}`) ? arg(name) : undefined;
const from = get('from'); const to = get('to'); const environment = get('environment');
if (!from || !to || !environment) throw new Error('Use --from ISO --to ISO --environment production|preview|test [--input export.json] [--output report.json]');
let events;
if (get('input')) events = JSON.parse(await readFile(get('input'), 'utf8'));
else {
  const url = process.env.SUPABASE_URL; const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error('Configure SUPABASE_URL e SUPABASE_SECRET_KEY no servidor ou use --input.');
  const data = []; const lower = new Date(Date.parse(from) - 24 * 60 * 60_000).toISOString();
  // Pull a lookback for session/action pairing and the first subsequent checkpoint.
  const upper = new Date(Date.parse(to) + 120_000).toISOString();
  for (let offset = 0; ; offset += 1000) {
    const query = new URLSearchParams({ select: '*', environment: `eq.${environment}`, and: `(occurred_at.gte.${lower},occurred_at.lt.${upper})`, order: 'occurred_at.asc,event_id.asc', limit: '1000', offset: String(offset) });
    const response = await fetch(`${url.replace(/\/$/, '')}/rest/v1/analytics_events?${query}`, { headers: { apikey: secret }, signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error(`Consulta de analytics falhou (${response.status}). Confira schema e permissões.`);
    const page = await response.json(); data.push(...page);
    if (page.length < 1000) break;
  }
  events = data;
}
const report = analyzeAnalytics(events, { from, to, environment, appVersion: get('version') });
const json = JSON.stringify(report, null, 2);
if (get('output')) await writeFile(get('output'), `${json}\n`); else process.stdout.write(`${json}\n`);
