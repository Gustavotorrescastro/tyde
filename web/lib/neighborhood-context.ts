export type CoverageBand = "high" | "intermediate" | "low";

export type NeighborhoodContext = {
  code: string;
  name: string;
  population2022: number;
  sanitation: {
    index: number;
    waterCoveragePercent: number;
    sewerCoveragePercent: number;
    wasteCollectionPercent: number;
    households: number;
    status: "CACHED";
    referenceYear: number;
    granularity: "NEIGHBORHOOD" | "DISTRICT_AGGREGATION";
  };
  rainfall: {
    rainfall24hMm: number;
    nearestStation: string;
    nearestDistanceKm: number;
    stationsUsed: string[];
    oldestObservedAt: string;
    status: "SNAPSHOT";
    observedAt: string;
    granularity: "NEIGHBORHOOD_INTERPOLATION" | "DISTRICT_AGGREGATION";
    method: string;
  };
  epidemiology: {
    totalRecords: number;
    totals: { dengue: number; chikungunya: number; zika: number };
    byYear: Record<string, { dengue: number; chikungunya: number; zika: number }>;
    availability: Record<string, { dengue: boolean; chikungunya: boolean; zika: boolean }>;
    annualAverageRecordsPer100k: number;
    period: { startYear: number; endYear: number };
    status: "CACHED";
    granularity: "NEIGHBORHOOD" | "DISTRICT_AGGREGATION";
    dataGaps: string[];
    note: string;
  };
};

export type NeighborhoodContextDataset = {
  metadata: {
    generatedAt: string;
    neighborhoodCount: number;
    methodologyVersion: string;
    sources: {
      population: { name: string; url: string; fileDate: string; granularity: string; referenceYear: number };
      sanitation: { name: string; url: string; fileDate: string; granularity: string; calculation: string };
      rainfall: { name: string; url: string; granularity: string; stationCount: number };
      epidemiology: {
        name: string;
        url: string;
        granularity: string;
        period: string;
        privacy: string;
        dataGaps: string[];
      };
    };
    unmatchedEpidemiologyNames: string[];
  };
  neighborhoods: NeighborhoodContext[];
};

export type TideEvent = { time: string; heightMeters: number };

export type TideDataset = {
  metadata: {
    provider: string;
    station: string;
    stationCoordinates: [number, number];
    timezone: string;
    referenceDatum: string;
    meanLevelMeters: number;
    year: number;
    sourceUrl: string;
    sourceSha256?: string;
    method: string;
  };
  events: TideEvent[];
};

export type TideSnapshot = {
  evaluatedAt: string;
  heightMeters: number;
  trend: "rising" | "falling" | "turning";
  previousEvent: TideEvent;
  nextEvent: TideEvent;
};

export function coverageBandFor(index: number): CoverageBand {
  if (index >= 90) return "high";
  if (index >= 75) return "intermediate";
  return "low";
}

/**
 * Interpolates between consecutive official low/high-tide events with a
 * half-cosine curve. This avoids inventing a neighborhood-specific tide:
 * every neighborhood references the same Porto do Recife station snapshot.
 */
export function tideAt(evaluatedAt: string, events: TideEvent[]): TideSnapshot | null {
  const target = Date.parse(evaluatedAt);
  if (!Number.isFinite(target) || events.length < 2) return null;

  const nextIndex = events.findIndex((event) => Date.parse(event.time) > target);
  if (nextIndex <= 0) return null;

  const previousEvent = events[nextIndex - 1];
  const nextEvent = events[nextIndex];
  const previousTime = Date.parse(previousEvent.time);
  const nextTime = Date.parse(nextEvent.time);
  if (!Number.isFinite(previousTime) || !Number.isFinite(nextTime) || nextTime <= previousTime) return null;

  const progress = Math.min(1, Math.max(0, (target - previousTime) / (nextTime - previousTime)));
  const easedProgress = (1 - Math.cos(Math.PI * progress)) / 2;
  const heightMeters = previousEvent.heightMeters
    + (nextEvent.heightMeters - previousEvent.heightMeters) * easedProgress;
  const delta = nextEvent.heightMeters - previousEvent.heightMeters;

  return {
    evaluatedAt,
    heightMeters: Number(heightMeters.toFixed(2)),
    trend: Math.abs(delta) < 0.01 ? "turning" : delta > 0 ? "rising" : "falling",
    previousEvent,
    nextEvent,
  };
}
