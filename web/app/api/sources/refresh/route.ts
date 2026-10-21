import { fetchApacUrl } from "../../../../lib/apac-client.js";
import { getLiveRainfall } from "../../../../lib/server/live-rainfall";

export const runtime = "nodejs";

const SOURCES = [
  {
    id: "sanitation",
    url: "https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/Agregados_por_Setores_Censitarios/Agregados_por_Bairro_csv/Agregados_por_bairros_caracteristicas_domicilio2_BR_20250417.zip",
  },
  {
    id: "rainfall",
    url: "https://geoportal.apac.pe.gov.br/server/rest/services/met_monitoramento_chuvas_pe/MapServer/4?f=json",
  },
  {
    id: "epidemiology",
    url: "https://dados.recife.pe.gov.br/api/3/action/package_show?id=casos-de-dengue-zika-e-chikungunya",
  },
  {
    id: "tide",
    url: "https://www.marinha.mil.br/chm/sites/www.marinha.mil.br.chm/files/dados_de_mare/24%20-%20PORTO%20DO%20RECIFE%20-%2082%20-%2084.pdf",
  },
  {
    id: "river-level",
    url: "https://geoportal.apac.pe.gov.br/server/rest/services/SIRH/mon_nivel_rios_pe/MapServer?f=json",
  },
  {
    id: "cemaden",
    url: "https://mapainterativo.cemaden.gov.br/",
  },
  {
    id: "civil-defense",
    url: "https://dados.recife.pe.gov.br/api/3/action/package_show?id=demandas-dos-cidadaos-e-servicos-dados-vivos-recife",
  },
] as const;

async function checkSource(source: (typeof SOURCES)[number]) {
  if (source.id === "rainfall") {
    try {
      await getLiveRainfall(true);
      return { id: source.id, available: true, status: 200 };
    } catch (error) {
      console.warn("[sources/refresh] rainfall", error);
      return { id: source.id, available: false, status: null };
    }
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7_000);
  const sourceFetch = source.url.startsWith("https://geoportal.apac.pe.gov.br/") ? fetchApacUrl : fetch;

  try {
    let response = await sourceFetch(source.url, {
      method: "HEAD",
      cache: "no-store",
      headers: { "User-Agent": "Tyde source health check" },
      signal: controller.signal,
    });

    if (response.status === 405 || response.status === 501) {
      response = await sourceFetch(source.url, {
        method: "GET",
        cache: "no-store",
        headers: { Range: "bytes=0-0", "User-Agent": "Tyde source health check" },
        signal: controller.signal,
      });
      void response.body?.cancel().catch(() => undefined);
    }

    return { id: source.id, available: response.ok, status: response.status };
  } catch (error) {
    console.warn(`[sources/refresh] ${source.id}`, error);
    return { id: source.id, available: false, status: null };
  } finally {
    clearTimeout(timeout);
  }
}

export async function POST(request: Request) {
  let sourceIds: string[] = [];
  try {
    const payload = await request.json() as { sourceIds?: unknown };
    if (Array.isArray(payload.sourceIds)) sourceIds = payload.sourceIds.filter((value): value is string => typeof value === "string");
  } catch {
    sourceIds = [];
  }
  const requestedSources = sourceIds.length ? SOURCES.filter((source) => sourceIds.includes(source.id)) : SOURCES;
  const sources = await Promise.all(requestedSources.map(checkSource));
  return Response.json({ checkedAt: new Date().toISOString(), sources }, {
    headers: { "Cache-Control": "no-store" },
  });
}
