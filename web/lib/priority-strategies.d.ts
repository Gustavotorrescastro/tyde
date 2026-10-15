import type { PriorityRankingEntry } from "./priority-ranking";

export type PriorityStrategy = "default" | "population" | "area" | "density";

export type PriorityStrategyEntry = PriorityRankingEntry & {
  strategy: PriorityStrategy;
  strategyValue: number;
  areaKm2: number;
  populationDensity: number;
};

export const PRIORITY_STRATEGIES: Readonly<Record<PriorityStrategy, {
  label: string;
  shortLabel: string;
  description: string;
}>>;

export function buildPriorityStrategyRanking(
  defaultRanking: PriorityRankingEntry[],
  areaByCode: Map<string, number>,
  strategy?: PriorityStrategy,
): PriorityStrategyEntry[];
