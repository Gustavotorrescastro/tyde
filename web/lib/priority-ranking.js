/** @typedef {import("./neighborhood-context").NeighborhoodContext} NeighborhoodContext */

export const PRIORITY_WEIGHTS = Object.freeze({
  sanitation: 0.5,
  rainfall: 0.3,
  epidemiology: 0.2,
});

export const RAINFALL_REFERENCE_MM = 50;
export const PRIORITY_METHOD_VERSION = "1.0.0";

function clampPercent(value) {
  return Math.min(100, Math.max(0, value));
}

/**
 * Relative midrank percentile. Equal observations receive the same pressure,
 * avoiding an arbitrary order between neighborhoods with identical values.
 *
 * @param {number} value
 * @param {number[]} values
 */
export function midrankPercentile(value, values) {
  const valid = values.filter(Number.isFinite);
  if (!Number.isFinite(value) || valid.length !== values.length) throw new TypeError("Percentile inputs must be finite");
  if (valid.length <= 1) return 0;
  const less = valid.filter((item) => item < value).length;
  const equal = valid.filter((item) => item === value).length;
  return clampPercent(((less + Math.max(0, equal - 1) / 2) / (valid.length - 1)) * 100);
}

/** @param {number} rainfall24hMm */
export function normalizeRainfallPressure(rainfall24hMm) {
  if (!Number.isFinite(rainfall24hMm)) throw new TypeError("Rainfall must be finite");
  return clampPercent((Math.max(0, rainfall24hMm) / RAINFALL_REFERENCE_MM) * 100);
}

/**
 * @param {number} position
 * @param {number} total
 * @returns {"top20" | "next30" | "remaining"}
 */
export function priorityLevelForPosition(position, total) {
  if (position <= Math.ceil(total * 0.2)) return "top20";
  if (position <= Math.ceil(total * 0.5)) return "next30";
  return "remaining";
}

/**
 * Builds a relative operational ranking. Tide is intentionally absent because
 * the Porto do Recife reference is identical for every neighborhood.
 *
 * @param {NeighborhoodContext[]} neighborhoods
 */
export function buildPriorityRanking(neighborhoods) {
  if (neighborhoods.length === 0) throw new TypeError("At least one neighborhood is required");
  if (new Set(neighborhoods.map((item) => item.code)).size !== neighborhoods.length) {
    throw new TypeError("Neighborhood codes must be unique");
  }
  for (const item of neighborhoods) {
    const required = [
      item.sanitation.index,
      item.rainfall.rainfall24hMm,
      item.epidemiology.annualAverageRecordsPer100k,
      item.epidemiology.totalRecords,
    ];
    if (!required.every(Number.isFinite)) throw new TypeError(`Incomplete priority inputs for ${item.name}`);
    if (item.sanitation.index < 0 || item.sanitation.index > 100
      || item.rainfall.rainfall24hMm < 0
      || item.epidemiology.annualAverageRecordsPer100k < 0
      || item.epidemiology.totalRecords < 0) {
      throw new RangeError(`Priority inputs out of range for ${item.name}`);
    }
  }

  const epidemiologyRates = neighborhoods.map((item) => item.epidemiology.annualAverageRecordsPer100k);
  const epidemiologyVolumes = neighborhoods.map((item) => item.epidemiology.totalRecords);

  const scored = neighborhoods.map((item) => {
    const epidemiologyRate = midrankPercentile(item.epidemiology.annualAverageRecordsPer100k, epidemiologyRates);
    const epidemiologyVolume = midrankPercentile(item.epidemiology.totalRecords, epidemiologyVolumes);
    const components = {
      sanitation: clampPercent(100 - item.sanitation.index),
      rainfall: normalizeRainfallPressure(item.rainfall.rainfall24hMm),
      epidemiology: (epidemiologyRate + epidemiologyVolume) / 2,
      epidemiologyRate,
      epidemiologyVolume,
    };
    const rankingBase = components.sanitation * PRIORITY_WEIGHTS.sanitation
      + components.rainfall * PRIORITY_WEIGHTS.rainfall
      + components.epidemiology * PRIORITY_WEIGHTS.epidemiology;
    const priorityScore = Math.round(rankingBase);

    return {
      code: item.code,
      name: item.name,
      population2022: item.population2022,
      sanitationIndex: item.sanitation.index,
      rainfall24hMm: item.rainfall.rainfall24hMm,
      epidemiologyAnnualRate: item.epidemiology.annualAverageRecordsPer100k,
      epidemiologyTotalRecords: item.epidemiology.totalRecords,
      priorityScore,
      components,
      rankingBase,
    };
  });

  scored.sort((left, right) => right.rankingBase - left.rankingBase
    || right.components.sanitation - left.components.sanitation
    || right.components.epidemiology - left.components.epidemiology
    || right.components.rainfall - left.components.rainfall
    || left.name.localeCompare(right.name, "pt-BR"));

  return scored.map((item, index) => ({
    code: item.code,
    name: item.name,
    population2022: item.population2022,
    sanitationIndex: item.sanitationIndex,
    rainfall24hMm: item.rainfall24hMm,
    epidemiologyAnnualRate: item.epidemiologyAnnualRate,
    epidemiologyTotalRecords: item.epidemiologyTotalRecords,
    priorityScore: item.priorityScore,
    components: item.components,
    position: index + 1,
    level: priorityLevelForPosition(index + 1, scored.length),
  }));
}
