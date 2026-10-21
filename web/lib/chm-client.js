import https from "node:https";
import { rootCertificates } from "node:tls";
import { CHM_CA } from "./chm-ca.js";

const TIDE_PDF_URL = "https://assets.marinha.mil.br/chm/sites/www.marinha.mil.br.chm/files/dados_de_mare/24%20-%20PORTO%20DO%20RECIFE%20-%2082%20-%2084.pdf";

export function checkChmTidePdf(timeoutMs = 7_000) {
  return new Promise((resolve, reject) => {
    // This host omits an intermediate certificate and sends a malformed CSP
    // header. Limit both compatibility settings to this exact PDF request.
    const request = https.get(TIDE_PDF_URL, {
      ca: [...rootCertificates, CHM_CA],
      insecureHTTPParser: true,
      headers: { Range: "bytes=0-3", "User-Agent": "Tyde source health check" },
      signal: AbortSignal.timeout(timeoutMs),
    }, (response) => {
      const status = response.statusCode ?? null;
      if ((status !== 200 && status !== 206) || !response.headers["content-type"]?.startsWith("application/pdf")) {
        response.resume();
        resolve({ available: false, status });
        return;
      }
      let prefix = Buffer.alloc(0);
      response.on("data", (chunk) => {
        prefix = Buffer.concat([prefix, chunk]).subarray(0, 4);
        if (prefix.length === 4) {
          resolve({ available: prefix.toString() === "%PDF", status });
          response.destroy();
        }
      });
      response.on("end", () => resolve({ available: prefix.toString() === "%PDF", status }));
      response.on("error", reject);
    });
    request.on("error", reject);
  });
}
