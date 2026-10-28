import NeighborhoodGeometry from "../../../recife-neighborhoods-map.json";
import { aggregateCivilDefenseCsv } from "../../../../lib/civil-defense-occurrences.js";
import Snapshot2023 from "../../../../data/civil-defense-2023.json";
import Snapshot2024 from "../../../../data/civil-defense-2024.json";

export const runtime = "nodejs";

const RESOURCES: Record<number, { url: string; page: string }> = {
  2024: {
    url: "https://dados.recife.pe.gov.br/dataset/ebda936c-f15a-4e0d-b8b6-5a9e270b0b67/resource/bbd37e34-44f7-4c21-a906-e4a2f560a359/download/atendimentos-2024.csv",
    page: "https://dados.recife.pe.gov.br/dataset/registro-de-atendimentos-da-defesa-civil/resource/bbd37e34-44f7-4c21-a906-e4a2f560a359",
  },
  2023: {
    url: "https://dados.recife.pe.gov.br/dataset/ebda936c-f15a-4e0d-b8b6-5a9e270b0b67/resource/0f276561-43c2-4233-a539-cbfdd1b38d16/download/atendimentos-2023.csv",
    page: "https://dados.recife.pe.gov.br/dataset/registro-de-atendimentos-da-defesa-civil/resource/0f276561-43c2-4233-a539-cbfdd1b38d16",
  },
};

type OccurrencePayload = {
  year: number;
  matchedRecords: number;
  unmatchedRecords: number;
  lastRecordDate: string | null;
  records: Array<{ code: string; total: number; categories: Record<string, number> }>;
  source: { name: string; url: string; importedAt: string; granularity: string };
};

// O JSON infere categorias opcionais como `undefined`; os arquivos só contêm chaves presentes.
const snapshots: Record<number, OccurrencePayload> = {
  2023: Snapshot2023 as OccurrencePayload,
  2024: Snapshot2024 as OccurrencePayload,
};
const cache = new Map<number, { expiresAt: number; data: OccurrencePayload }>();
const inFlight = new Map<number, Promise<OccurrencePayload>>();

async function loadYear(year: number): Promise<OccurrencePayload> {
  const cached = cache.get(year);
  if (cached && cached.expiresAt > Date.now()) return cached.data;
  const pending = inFlight.get(year);
  if (pending) return pending;
  const request = (async () => {
    const resource = RESOURCES[year];
    const response = await fetch(resource.url, { signal: AbortSignal.timeout(6_000), cache: "no-store" });
    if (!response.ok) throw new Error(`Fonte da Defesa Civil respondeu ${response.status}`);
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > 30_000_000) throw new Error("Arquivo de atendimentos maior que o limite esperado");
    let csv: string;
    try { csv = new TextDecoder("utf-8", { fatal: true }).decode(buffer); }
    catch { csv = new TextDecoder("windows-1252").decode(buffer); }
    const neighborhoods = NeighborhoodGeometry.features.map((feature) => ({
      code: feature.properties.code,
      name: feature.properties.name,
    }));
    const aggregate = aggregateCivilDefenseCsv(csv, year, neighborhoods);
    if (!aggregate.matchedRecords) throw new Error("CSV oficial sem bairros reconhecidos");
    const data = {
      ...aggregate,
      source: {
        name: "Prefeitura do Recife · Registro de Atendimentos da Defesa Civil",
        url: resource.page,
        importedAt: new Date().toISOString(),
        granularity: "Bairro informado no registro; sem coordenadas publicadas",
      },
    };
    cache.set(year, { expiresAt: Date.now() + 24 * 60 * 60_000, data });
    return data;
  })();
  inFlight.set(year, request);
  try { return await request; }
  finally { inFlight.delete(year); }
}

export async function GET(request: Request) {
  const year = Number(new URL(request.url).searchParams.get("year") ?? "2024");
  if (!RESOURCES[year]) return Response.json({ error: "Escolha 2023 ou 2024." }, { status: 400 });
  try {
    const data = await loadYear(year);
    return Response.json(data, { headers: { "Cache-Control": "public, max-age=0, s-maxage=3600" } });
  } catch (error) {
    console.error("[public/occurrences] Falha ao ler atendimentos oficiais", error instanceof Error ? error.message : error);
    return Response.json(snapshots[year], { headers: { "Cache-Control": "public, max-age=0, s-maxage=3600" } });
  }
}
