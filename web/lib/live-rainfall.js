export const APAC_LAYER_URL = "https://geoportal.apac.pe.gov.br/server/rest/services/met_monitoramento_chuvas_pe/MapServer/4";
export const APAC_QUERY_URL = `${APAC_LAYER_URL}/query?where=1%3D1&outFields=*&returnGeometry=true&f=geojson`;
const RECIFE_IBGE_CODE = "2611606";
const MAX_STATION_AGE_MS = 2 * 60 * 60 * 1_000;

function featureCenter(feature) {
  const bbox = [Infinity, Infinity, -Infinity, -Infinity];
  for (const polygon of feature.geometry.coordinates) {
    for (const ring of polygon) {
      for (const [longitude, latitude] of ring) {
        bbox[0] = Math.min(bbox[0], longitude);
        bbox[1] = Math.min(bbox[1], latitude);
        bbox[2] = Math.max(bbox[2], longitude);
        bbox[3] = Math.max(bbox[3], latitude);
      }
    }
  }
  return [(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2];
}

function haversineKm([longitudeA, latitudeA], [longitudeB, latitudeB]) {
  const radians = (degrees) => (degrees * Math.PI) / 180;
  const deltaLatitude = radians(latitudeB - latitudeA);
  const deltaLongitude = radians(longitudeB - longitudeA);
  const a = Math.sin(deltaLatitude / 2) ** 2
    + Math.cos(radians(latitudeA)) * Math.cos(radians(latitudeB)) * Math.sin(deltaLongitude / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parseTimestamp(value) {
  const match = String(value ?? "").match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})/);
  return match ? `${match[1]}T${match[2]}-03:00` : null;
}

export function rainfallFromApac(payload, geography, now = Date.now()) {
  if (!Array.isArray(payload?.features) || !Array.isArray(geography?.features)) {
    throw new Error("Invalid APAC response or Recife geography");
  }
  const stations = payload.features
    .filter((feature) => String(feature.properties?.cod_municipio) === RECIFE_IBGE_CODE)
    .map((feature) => ({
      name: String(feature.properties.nome ?? ""),
      coordinates: feature.geometry?.coordinates,
      rainfall24hMm: Number(feature.properties.horas_24),
      observedAt: parseTimestamp(feature.properties.ultima_leitura_data_hora),
    }))
    .filter((station) => {
      const age = now - Date.parse(station.observedAt);
      return station.name && Array.isArray(station.coordinates)
        && station.coordinates.length === 2 && station.coordinates.every(Number.isFinite)
        && Number.isFinite(station.rainfall24hMm) && station.rainfall24hMm >= 0
        && Number.isFinite(age) && age >= -5 * 60_000 && age <= MAX_STATION_AGE_MS;
    });
  if (stations.length < 3) throw new Error(`Only ${stations.length} recent APAC stations available in Recife`);

  const rainfalls = Object.fromEntries(geography.features.map((feature) => {
    const nearest = stations
      .map((station) => ({ ...station, distanceKm: haversineKm(featureCenter(feature), station.coordinates) }))
      .sort((left, right) => left.distanceKm - right.distanceKm)
      .slice(0, 4);
    const used = nearest[0].distanceKm < 0.15 ? nearest.slice(0, 1) : nearest;
    const weighted = used.map((station) => ({ ...station, weight: 1 / Math.max(station.distanceKm, 0.1) ** 2 }));
    const totalWeight = weighted.reduce((total, station) => total + station.weight, 0);
    const rainfall24hMm = used.length === 1
      ? used[0].rainfall24hMm
      : weighted.reduce((total, station) => total + station.rainfall24hMm * station.weight, 0) / totalWeight;
    const times = used.map((station) => station.observedAt).sort();
    return [String(feature.properties.code), {
      rainfall24hMm: Number(rainfall24hMm.toFixed(1)),
      nearestStation: used[0].name,
      nearestDistanceKm: Number(used[0].distanceKm.toFixed(2)),
      stationsUsed: used.map((station) => station.name),
      oldestObservedAt: times[0],
      observedAt: times.at(-1),
      status: "SNAPSHOT",
      granularity: "NEIGHBORHOOD_INTERPOLATION",
      method: "IDW p=2 das quatro estações válidas mais próximas",
    }];
  }));
  if (Object.keys(rainfalls).length !== 94) throw new Error("Incomplete Recife rainfall coverage");
  return { rainfalls, stationCount: stations.length };
}
