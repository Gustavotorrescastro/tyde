import SnapshotManifest from "../../../civil-defense-snapshots.json";

export const runtime = "nodejs";

type OccurrencePayload = {
  year: number;
  matchedRecords: number;
  unmatchedRecords: number;
  lastRecordDate: string | null;
  records: Array<{ code: string; total: number; categories: Record<string, number> }>;
  source: { name: string; url: string; importedAt: string; granularity: string };
};

const snapshots = (SnapshotManifest as unknown as { snapshots: Record<number, OccurrencePayload> }).snapshots;
const availableYears = Object.keys(snapshots).map(Number).sort((left, right) => right - left);
const latestYear = availableYears[0];
const cacheHeaders = { "Cache-Control": "public, max-age=0, s-maxage=3600" };

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (url.searchParams.get("years") === "1") {
    return Response.json({
      generatedAt: SnapshotManifest.metadata.generatedAt,
      availableYears,
      latestYear,
    }, { headers: cacheHeaders });
  }

  const requested = url.searchParams.get("year");
  const year = requested === null ? latestYear : Number(requested);
  const data = snapshots[year];
  if (!Number.isInteger(year) || !data) {
    return Response.json({
      error: "Ano sem base anual válida da Defesa Civil.",
      availableYears,
    }, { status: 400, headers: cacheHeaders });
  }

  return Response.json(data, { headers: cacheHeaders });
}
