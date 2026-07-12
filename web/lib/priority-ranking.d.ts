import type { NeighborhoodContext } from "./neighborhood-context";

export type PriorityLevel = "top20" | "next30" | "remaining";

export type PriorityComponents = {
  sanitation: number;
  rainfall: number;
  epidemiology: number;
  epidemiologyRate: number;
  epidemiologyVolume: number;
};

export type PriorityRankingEntry = {
  code: string;
  name: string;
  population2022: number;
  sanitationIndex: number;
  rainfall24hMm: number;
  epidemiologyAnnualRate: number;
  epidemiologyTotalRecords: number;
  priorityScore: number;
  components: PriorityComponents;
  position: number;
  level: PriorityLevel;
};

export const PRIORITY_WEIGHTS: Readonly<{
  sanitation: 0.5;
  rainfall: 0.3;
  epidemiology: 0.2;
}>;

export const RAINFALL_REFERENCE_MM: 50;
export const PRIORITY_METHOD_VERSION: "1.0.0";

export function midrankPercentile(value: number, values: number[]): number;
export function normalizeRainfallPressure(rainfall24hMm: number): number;
export function priorityLevelForPosition(position: number, total: number): PriorityLevel;
export function buildPriorityRanking(neighborhoods: NeighborhoodContext[]): PriorityRankingEntry[];
