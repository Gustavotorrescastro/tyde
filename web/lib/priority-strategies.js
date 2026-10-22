import { midrankPercentile, priorityLevelForPosition } from "./priority-ranking.js";

export const PRIORITY_STRATEGIES = Object.freeze({
  default: {
    label: "Índice Tyde",
    shortLabel: "Padrão",
    description: "Saneamento, chuva e histórico epidemiológico",
  },
  population: {
    label: "População exposta",
    shortLabel: "População",
    description: "Mais habitantes primeiro",
  },
  area: {
    label: "Extensão territorial",
    shortLabel: "Área",
    description: "Territórios de maior área primeiro",
  },
  density: {
    label: "Densidade populacional",
    shortLabel: "Densidade",
    description: "Mais habitantes por km² primeiro",
  },
});

function finiteArea(areaByCode, code) {
  const area = Number(areaByCode.get(code));
  return Number.isFinite(area) && area > 0 ? area : 0;
}

/**
 * Reorders the supplied territories under a declared planning perspective.
 * The default strategy preserves the operational Tyde ranking unchanged.
 *
 * @param {import("./priority-ranking.js").PriorityRankingEntry[]} defaultRanking
 * @param {Map<string, number>} areaByCode
 * @param {keyof typeof PRIORITY_STRATEGIES} strategy
 */
export function buildPriorityStrategyRanking(defaultRanking, areaByCode, strategy = "default") {
  if (!(strategy in PRIORITY_STRATEGIES)) throw new TypeError(`Unknown priority strategy: ${strategy}`);

  if (strategy === "default") {
    return defaultRanking.map((item) => ({
      ...item,
      strategy,
      strategyValue: item.priorityScore,
      areaKm2: finiteArea(areaByCode, item.code),
      populationDensity: finiteArea(areaByCode, item.code) > 0
        ? item.population2022 / finiteArea(areaByCode, item.code)
        : 0,
    }));
  }

  const withValues = defaultRanking.map((item) => {
    const areaKm2 = finiteArea(areaByCode, item.code);
    const populationDensity = areaKm2 > 0 ? item.population2022 / areaKm2 : 0;
    const strategyValue = strategy === "population"
      ? item.population2022
      : strategy === "area"
        ? areaKm2
        : populationDensity;
    return { ...item, areaKm2, populationDensity, strategyValue, strategy };
  });
  const values = withValues.map((item) => item.strategyValue);

  withValues.sort((left, right) => right.strategyValue - left.strategyValue
    || left.name.localeCompare(right.name, "pt-BR"));

  return withValues.map((item, index) => ({
    ...item,
    priorityScore: Math.round(midrankPercentile(item.strategyValue, values)),
    position: index + 1,
    level: priorityLevelForPosition(index + 1, withValues.length),
  }));
}
