import { rootCertificates } from "node:tls";
import { Agent, fetch } from "undici";
import { APAC_CA } from "./apac-ca.js";
import { APAC_QUERY_URL } from "./live-rainfall.js";

// The geoportal omits two intermediate certificates. Supply only those
// certificates for this origin while preserving normal hostname validation.
const dispatcher = new Agent({ connect: { ca: [...rootCertificates, APAC_CA] } });

export function fetchApacUrl(url, options) {
  return fetch(url, { ...options, dispatcher });
}

export async function fetchApacRainfall(timeoutMs = 15_000) {
  const response = await fetchApacUrl(APAC_QUERY_URL, {
    headers: { Accept: "application/geo+json" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`APAC HTTP ${response.status}`);
  return response.json();
}
