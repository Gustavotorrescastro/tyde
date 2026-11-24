import { publicConfig } from "../../../../lib/analytics/ingestion";
import { analyticsSettings } from "../../../../lib/analytics/settings";

export async function GET() {
  return Response.json(publicConfig(analyticsSettings()), { headers: { "Cache-Control": "no-store" } });
}
