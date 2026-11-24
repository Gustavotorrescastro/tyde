import { ingest } from "../../../../lib/analytics/ingestion";
import { analyticsSettings } from "../../../../lib/analytics/settings";

export async function POST(request: Request) { return ingest(request, analyticsSettings()); }
