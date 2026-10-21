import RecifeGeometry from "../../app/recife-neighborhoods-map.json";
import { fetchApacRainfall } from "../apac-client.js";
import { rainfallFromApac } from "../live-rainfall.js";
import type { NeighborhoodContext } from "../neighborhood-context";

const CACHE_MS = 5 * 60_000;

export type LiveRainfall = {
  checkedAt: string;
  stationCount: number;
  rainfalls: Record<string, NeighborhoodContext["rainfall"]>;
};

let cached: { expiresAt: number; value: LiveRainfall } | undefined;
let pending: Promise<LiveRainfall> | undefined;

export async function getLiveRainfall(force = false): Promise<LiveRainfall> {
  if (!force && cached && Date.now() < cached.expiresAt) return cached.value;
  if (pending) return pending;
  pending = (async () => {
    const payload = await fetchApacRainfall();
    const result = rainfallFromApac(payload, RecifeGeometry) as Pick<LiveRainfall, "rainfalls" | "stationCount">;
    const value = { ...result, checkedAt: new Date().toISOString() };
    cached = { expiresAt: Date.now() + CACHE_MS, value };
    return value;
  })();
  try {
    return await pending;
  } finally {
    pending = undefined;
  }
}
