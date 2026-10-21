import { getLiveRainfall } from "../../../../lib/server/live-rainfall";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const live = await getLiveRainfall(new URL(request.url).searchParams.get("refresh") === "1");
    return Response.json(live, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[live/rainfall] APAC update failed", error);
    return Response.json({ error: "Não foi possível obter leituras recentes da APAC." }, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
