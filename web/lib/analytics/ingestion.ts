import { ENVIRONMENTS, validEvent, type Environment } from "./contract.ts";

type Settings = { enabled?: string; url?: string; secret?: string; environment?: string; version?: string };
export function publicConfig(settings: Settings) {
  let validUrl = false;
  try { const url = new URL(settings.url ?? ""); validUrl = url.protocol === "https:" && !url.username && !url.password && url.pathname === "/"; } catch { /* unconfigured */ }
  const environment = settings.environment as Environment;
  return {
    enabled: settings.enabled === "true" && validUrl && Boolean(settings.secret) && ENVIRONMENTS.includes(environment),
    environment: ENVIRONMENTS.includes(environment) ? environment : "development",
    app_version: /^[a-zA-Z0-9._-]{1,64}$/.test(settings.version ?? "") ? settings.version! : "v2-analytics-1",
  };
}
const response = (status: number, error: string) => Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
export async function ingest(request: Request, settings: Settings, send: typeof fetch = fetch) {
  const config = publicConfig(settings);
  if (!config.enabled) return response(503, "Analytics indisponível.");
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin || request.headers.get("sec-fetch-site") === "cross-site") return response(403, "Origem inválida.");
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return response(415, "Formato inválido.");
  if (Number(request.headers.get("content-length")) > 64_000) return response(413, "Lote muito grande.");
  let payload: unknown;
  try {
    const reader = request.body?.getReader();
    if (!reader) return response(400, "Lote inválido.");
    const chunks: Uint8Array[] = []; let size = 0;
    while (true) {
      const { value, done } = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > 64_000) { await reader.cancel(); return response(413, "Lote muito grande."); }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    payload = JSON.parse(new TextDecoder().decode(bytes));
  } catch { return response(400, "JSON inválido."); }
  if (!payload || typeof payload !== "object" || Object.keys(payload).join() !== "events") return response(400, "Lote inválido.");
  const events = (payload as { events: unknown[] }).events;
  if (!Array.isArray(events) || events.length < 1 || events.length > 25 || !events.every(validEvent)) return response(400, "Contrato de evento inválido.");
  const now = Date.now();
  if (events.some((e) => Date.parse(e.occurred_at) > now + 5 * 60_000 || Date.parse(e.occurred_at) < now - 24 * 60 * 60_000)) return response(400, "Relógio fora da janela de ingestão.");
  const received = new Date(now).toISOString();
  const rows = [...new Map(events.map((event) => [event.event_id, {
    ...event, environment: config.environment, app_version: config.app_version, received_at: received,
  }])).values()];
  try {
    const result = await send(`${settings.url!.replace(/\/$/, "")}/rest/v1/analytics_events?on_conflict=event_id`, {
      method: "POST", headers: { apikey: settings.secret!, "Content-Type": "application/json", Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify(rows), signal: AbortSignal.timeout(8_000),
    });
    if (!result.ok) return response(503, "Armazenamento de analytics indisponível.");
    return Response.json({ accepted: events.length }, { headers: { "Cache-Control": "no-store" } });
  } catch { return response(503, "Armazenamento de analytics indisponível."); }
}
