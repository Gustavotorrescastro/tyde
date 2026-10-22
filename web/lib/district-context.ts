import type { NeighborhoodContext, NeighborhoodContextDataset } from "./neighborhood-context";

export type DistrictDefinition = {
  code: string;
  name: string;
  districtNumber: number;
  areaKm2: number;
  neighborhoodCodes: string[];
};

const DISEASES = ["dengue", "chikungunya", "zika"] as const;

function round(value: number, places = 2) {
  return Number(value.toFixed(places));
}

function weightedPercent(members: NeighborhoodContext[], key: "waterCoveragePercent" | "sewerCoveragePercent" | "wasteCollectionPercent") {
  const households = members.reduce((sum, item) => sum + item.sanitation.households, 0);
  return households ? members.reduce((sum, item) => sum + item.sanitation[key] * item.sanitation.households, 0) / households : 0;
}

export function aggregateDistricts(dataset: NeighborhoodContextDataset, definitions: DistrictDefinition[], areaByNeighborhood: Map<string, number>): NeighborhoodContextDataset {
  const byCode = new Map(dataset.neighborhoods.map((item) => [item.code, item]));
  const assigned = new Set<string>();
  const districts = definitions.map((definition): NeighborhoodContext => {
    const members = definition.neighborhoodCodes.map((code) => {
      const item = byCode.get(code);
      if (!item || assigned.has(code)) throw new Error(`Vínculo inválido no ${definition.name}: ${code}`);
      assigned.add(code);
      return item;
    });
    if (!members.length) throw new Error(`${definition.name} não possui bairros`);

    const population2022 = members.reduce((sum, item) => sum + item.population2022, 0);
    const households = members.reduce((sum, item) => sum + item.sanitation.households, 0);
    const waterCoveragePercent = weightedPercent(members, "waterCoveragePercent");
    const sewerCoveragePercent = weightedPercent(members, "sewerCoveragePercent");
    const wasteCollectionPercent = weightedPercent(members, "wasteCollectionPercent");
    const areas = members.map((item) => areaByNeighborhood.get(item.code) ?? 0);
    const totalArea = areas.reduce((sum, area) => sum + area, 0);
    if (totalArea <= 0) throw new Error(`Áreas dos bairros ausentes no ${definition.name}`);
    const rainfall24hMm = members.reduce((sum, item, index) => sum + item.rainfall.rainfall24hMm * areas[index], 0) / totalArea;

    const years = Object.keys(members[0].epidemiology.byYear);
    const byYear: NeighborhoodContext["epidemiology"]["byYear"] = {};
    const availability: NeighborhoodContext["epidemiology"]["availability"] = {};
    for (const year of years) {
      byYear[year] = { dengue: 0, chikungunya: 0, zika: 0 };
      availability[year] = { dengue: true, chikungunya: true, zika: true };
      for (const member of members) for (const disease of DISEASES) {
        byYear[year][disease] += member.epidemiology.byYear[year]?.[disease] ?? 0;
        availability[year][disease] &&= member.epidemiology.availability[year]?.[disease] ?? false;
      }
    }
    const totals = {
      dengue: members.reduce((sum, item) => sum + item.epidemiology.totals.dengue, 0),
      chikungunya: members.reduce((sum, item) => sum + item.epidemiology.totals.chikungunya, 0),
      zika: members.reduce((sum, item) => sum + item.epidemiology.totals.zika, 0),
    };
    const totalRecords = totals.dengue + totals.chikungunya + totals.zika;
    const period = members[0].epidemiology.period;
    const periodYears = period.endYear - period.startYear + 1;
    const oldestObservedAt = members.map((item) => item.rainfall.oldestObservedAt).sort()[0];
    const observedAt = members.map((item) => item.rainfall.observedAt).sort()[0];

    return {
      code: definition.code,
      name: definition.name,
      population2022,
      sanitation: {
        index: round((waterCoveragePercent + sewerCoveragePercent + wasteCollectionPercent) / 3),
        waterCoveragePercent: round(waterCoveragePercent),
        sewerCoveragePercent: round(sewerCoveragePercent),
        wasteCollectionPercent: round(wasteCollectionPercent),
        households,
        status: "CACHED",
        referenceYear: members[0].sanitation.referenceYear,
        granularity: "DISTRICT_AGGREGATION",
      },
      rainfall: {
        rainfall24hMm: round(rainfall24hMm),
        nearestStation: "Agregação dos bairros do distrito",
        nearestDistanceKm: 0,
        stationsUsed: [...new Set(members.flatMap((item) => item.rainfall.stationsUsed))],
        oldestObservedAt,
        status: "SNAPSHOT",
        observedAt,
        granularity: "DISTRICT_AGGREGATION",
        method: "Média ponderada pela área dos valores interpolados nos bairros; não é medição distrital direta.",
      },
      epidemiology: {
        totalRecords,
        totals,
        byYear,
        availability,
        annualAverageRecordsPer100k: population2022 > 0 ? round(totalRecords / periodYears / population2022 * 100_000) : 0,
        period,
        status: "CACHED",
        granularity: "DISTRICT_AGGREGATION",
        dataGaps: [...new Set(members.flatMap((item) => item.epidemiology.dataGaps))],
        note: "Soma dos registros dos bairros vinculados oficialmente ao distrito; taxa recalculada com a população distrital.",
      },
    };
  });
  if (assigned.size !== dataset.neighborhoods.length) throw new Error(`Vínculos distritais cobrem ${assigned.size} de ${dataset.neighborhoods.length} bairros`);
  return { metadata: dataset.metadata, neighborhoods: districts };
}
