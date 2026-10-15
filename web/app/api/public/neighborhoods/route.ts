import NeighborhoodContextJson from "../../../neighborhood-context.json";
import RecifeGeometry from "../../../recife-neighborhoods-map.json";
import type { NeighborhoodContextDataset } from "../../../../lib/neighborhood-context";
import { buildPriorityRanking } from "../../../../lib/priority-ranking.js";

const contextData = NeighborhoodContextJson as unknown as NeighborhoodContextDataset;
const geography = RecifeGeometry as unknown as {
  features: Array<{ properties: { code: string; rpa: number; microregion: number; areaKm2: number } }>;
};

export async function GET(request: Request) {
  const url = new URL(request.url);
  const requestedCode = url.searchParams.get("code")?.trim();
  const download = url.searchParams.get("download") === "1";
  const priorityByCode = new Map(buildPriorityRanking(contextData.neighborhoods).map((item) => [item.code, item]));
  const territoryByCode = new Map(geography.features.map((item) => [item.properties.code, item.properties]));

  const records = contextData.neighborhoods
    .filter((item) => !requestedCode || item.code === requestedCode)
    .map((item) => {
      const territory = territoryByCode.get(item.code);
      const priority = priorityByCode.get(item.code);
      return {
        code: item.code,
        name: item.name,
        rpa: territory?.rpa ?? null,
        microregion: territory?.microregion ?? null,
        areaKm2: territory?.areaKm2 ?? null,
        population2022: item.population2022,
        sanitation: item.sanitation,
        rainfall: item.rainfall,
        epidemiology: item.epidemiology,
        defaultPriority: priority ? {
          position: priority.position,
          score: priority.priorityScore,
          level: priority.level,
          methodVersion: "1.0.0",
        } : null,
      };
    });

  if (requestedCode && records.length === 0) {
    return Response.json({ error: "Bairro não encontrado", code: requestedCode }, { status: 404 });
  }

  const payload = {
    metadata: {
      publisher: "Tyde",
      apiVersion: "1.0.0",
      generatedAt: contextData.metadata.generatedAt,
      methodologyVersion: contextData.metadata.methodologyVersion,
      neighborhoodCount: records.length,
      historyPeriod: contextData.metadata.sources.epidemiology.period,
      granularity: "NEIGHBORHOOD",
      privacy: "Somente dados agregados por bairro; nenhum registro individual é publicado.",
      attribution: contextData.metadata.sources,
    },
    data: records,
  };

  const headers = new Headers({
    "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
    "Content-Type": "application/json; charset=utf-8",
    "X-Tyde-Methodology-Version": contextData.metadata.methodologyVersion,
  });
  if (download) headers.set("Content-Disposition", `attachment; filename="tyde-recife-${contextData.metadata.generatedAt.slice(0, 10)}.json"`);

  return new Response(`${JSON.stringify(payload, null, download ? 2 : 0)}\n`, { headers });
}
