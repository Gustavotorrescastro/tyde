import { fetchApacUrl } from "../../../../lib/apac-client.js";
import { checkChmTidePdf } from "../../../../lib/chm-client.js";
import { getLiveRainfall } from "../../../../lib/server/live-rainfall";
import { isRecentObservation, latestSedecResource, recifeTimestamp } from "../../../../lib/source-health.js";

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
    url: "https://geoportal.apac.pe.gov.br/server/rest/services/SIRH/mon_nivel_rios_pe/MapServer/0/query?f=json&where=1%3D1&outFields=namestation%2Cdata_hora_medicao&orderByFields=data_hora_medicao%20DESC&resultRecordCount=1",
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
      const rainfall = await getLiveRainfall(true);
      const observedAt = Object.values(rainfall.rainfalls).map((item) => item.observedAt).sort().at(-1);
      return { id: source.id, available: true, status: 200, state: "recent", observedAt };
    } catch (error) {
      console.warn("[sources/refresh] rainfall", error);
      return { id: source.id, available: false, status: null, state: "unavailable" };
    }
  }
  if (source.id === "tide") {
    try {
      const result = await checkChmTidePdf();
      return { id: source.id, ...result, state: result.available ? "reachable" : "unavailable" };
    } catch (error) {
      console.warn("[sources/refresh] tide", error);
      return { id: source.id, available: false, status: null, state: "unavailable" };
    }
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  const sourceFetch = source.url.startsWith("https://geoportal.apac.pe.gov.br/") ? fetchApacUrl : fetch;

  try {
    if (source.id === "river-level") {
      const response = await fetchApacUrl(source.url, { signal: controller.signal, cache: "no-store" });
      if (!response.ok) return { id: source.id, available: false, status: response.status, state: "unavailable" };
      const payload = await response.json() as { features?: Array<{ attributes?: { data_hora_medicao?: string } }> };
      const observedAt = recifeTimestamp(payload.features?.[0]?.attributes?.data_hora_medicao);
      if (!observedAt) return { id: source.id, available: false, status: response.status, state: "unavailable" };
      return { id: source.id, available: true, status: response.status,
        state: isRecentObservation(observedAt, 3 * 60 * 60_000) ? "recent" : "stale", observedAt };
    }
    if (source.id === "civil-defense") {
      const catalogResponse = await fetch(source.url, { signal: controller.signal, cache: "no-store" });
      if (!catalogResponse.ok) return { id: source.id, available: false, status: catalogResponse.status, state: "unavailable" };
      const catalog = await catalogResponse.json() as { success?: boolean; result?: { resources?: unknown[] } };
      const resource = latestSedecResource(catalog.result?.resources) as { id?: string } | undefined;
      if (!catalog.success || !resource?.id) return { id: source.id, available: false, status: catalogResponse.status, state: "unavailable" };
      const dataUrl = new URL("https://dados.recife.pe.gov.br/api/3/action/datastore_search");
      dataUrl.searchParams.set("resource_id", resource.id);
      dataUrl.searchParams.set("sort", "solicitacao_data desc, solicitacao_hora desc");
      dataUrl.searchParams.set("limit", "1");
      const dataResponse = await fetch(dataUrl, { signal: controller.signal, cache: "no-store" });
      if (!dataResponse.ok) return { id: source.id, available: false, status: dataResponse.status, state: "unavailable" };
      const data = await dataResponse.json() as { success?: boolean; result?: { records?: Array<{ solicitacao_data?: string; solicitacao_hora?: string }> } };
      const record = data.result?.records?.[0];
      const observedAt = recifeTimestamp(`${record?.solicitacao_data?.slice(0, 10) ?? ""} ${record?.solicitacao_hora ?? "00:00"}:00`);
      if (!data.success || !observedAt) return { id: source.id, available: false, status: dataResponse.status, state: "unavailable" };
      return { id: source.id, available: true, status: dataResponse.status,
        state: isRecentObservation(observedAt, 24 * 60 * 60_000) ? "recent" : "stale", observedAt };
    }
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

    return { id: source.id, available: response.ok, status: response.status, state: response.ok ? "reachable" : "unavailable" };
  } catch (error) {
    console.warn(`[sources/refresh] ${source.id}`, error);
    return { id: source.id, available: false, status: null, state: "unavailable" };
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
