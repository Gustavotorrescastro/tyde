import NeighborhoodContextJson from "../../../neighborhood-context.json";
import NeighborhoodGeometry from "../../../recife-neighborhoods-map.json";
import DistrictGeometry from "../../../recife-districts-map.json";
import type { NeighborhoodContextDataset } from "../../../../lib/neighborhood-context";
import { aggregateDistricts, type DistrictDefinition } from "../../../../lib/district-context";
import { buildPriorityRanking } from "../../../../lib/priority-ranking.js";
import { getLiveRainfall } from "../../../../lib/server/live-rainfall";

export const runtime = "nodejs";

const contextData = NeighborhoodContextJson as unknown as NeighborhoodContextDataset;
const definitions = DistrictGeometry.features.map((feature) => feature.properties) as DistrictDefinition[];
const areaByNeighborhood = new Map(NeighborhoodGeometry.features.map((feature) => [feature.properties.code, feature.properties.areaKm2]));

export async function GET(request: Request) {
  const url = new URL(request.url);
  const requestedCode = url.searchParams.get("code")?.trim();
  const download = url.searchParams.get("download") === "1";
  const live = await getLiveRainfall().catch((error) => {
    console.error("[public/districts] APAC update failed", error);
    return null;
  });
  const neighborhoods = contextData.neighborhoods.map((item) => ({
    ...item,
    rainfall: live?.rainfalls[item.code] ?? item.rainfall,
  }));
  const districts = aggregateDistricts({ ...contextData, neighborhoods }, definitions, areaByNeighborhood).neighborhoods;
  const rankingByCode = new Map(buildPriorityRanking(districts).map((item) => [item.code, item]));
  const definitionByCode = new Map(definitions.map((item) => [item.code, item]));
  const records = districts.filter((item) => !requestedCode || item.code === requestedCode).map((item) => {
    const definition = definitionByCode.get(item.code);
    const priority = rankingByCode.get(item.code);
    return {
      code: item.code,
      name: item.name,
      districtNumber: definition?.districtNumber ?? null,
      areaKm2: definition?.areaKm2 ?? null,
      neighborhoodCodes: definition?.neighborhoodCodes ?? [],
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
  if (requestedCode && records.length === 0) return Response.json({ error: "Distrito sanitário não encontrado", code: requestedCode }, { status: 404 });

  const payload = {
    metadata: {
      publisher: "Tyde",
      apiVersion: "1.0.0",
      generatedAt: contextData.metadata.generatedAt,
      rainfallCheckedAt: live?.checkedAt ?? null,
      rainfallStatus: live ? "LIVE" : "FALLBACK_SNAPSHOT",
      districtCount: records.length,
      neighborhoodCount: contextData.neighborhoods.length,
      granularity: "DISTRICT_AGGREGATION",
      districtGeometry: DistrictGeometry.metadata,
      methodologyVersion: contextData.metadata.methodologyVersion,
      methodology: "Saneamento ponderado por domicílios; chuva interpolada nos bairros ponderada por área; registros epidemiológicos somados e taxa recalculada pela população do distrito. Ranking relativo exploratório, pendente de validação.",
      attribution: contextData.metadata.sources,
      privacy: "Somente dados territoriais agregados; nenhum registro individual é publicado.",
    },
    data: records,
  };
  const headers = new Headers({
    "Cache-Control": live ? "public, max-age=0, s-maxage=300" : "no-store",
    "Content-Type": "application/json; charset=utf-8",
    "X-Tyde-Methodology-Version": contextData.metadata.methodologyVersion,
  });
  if (download) headers.set("Content-Disposition", `attachment; filename="tyde-recife-distritos-${contextData.metadata.generatedAt.slice(0, 10)}.json"`);
  return new Response(`${JSON.stringify(payload, null, download ? 2 : 0)}\n`, { headers });
}
