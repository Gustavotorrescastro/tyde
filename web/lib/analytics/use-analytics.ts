"use client";
import { useEffect } from "react";
import { mountAnalytics, updateAnalyticsContext } from "./client.ts";
import type { OverlayId } from "./contract.ts";

export function useAnalytics(overlays: OverlayId[], territoryLevel: "district" | "neighborhood") {
  const overlayKey = overlays.join(",");
  useEffect(() => mountAnalytics({ overlays: [], territoryLevel: "district" }), []);
  useEffect(() => {
    updateAnalyticsContext({ overlays: overlayKey ? overlayKey.split(",") as OverlayId[] : [], territoryLevel });
  }, [overlayKey, territoryLevel]);
}
