import https from "node:https";
import { rootCertificates } from "node:tls";
import { CHM_CA } from "./chm-ca.js";

const TIDE_PDF_URL = "https://assets.marinha.mil.br/chm/sites/www.marinha.mil.br.chm/files/dados_de_mare/24%20-%20PORTO%20DO%20RECIFE%20-%2082%20-%2084.pdf";

export function downloadChmTidePdf(timeoutMs = 30_000) {
  return new Promise((resolve, reject) => {
    const request = https.get(TIDE_PDF_URL, {
      ca: [...rootCertificates, CHM_CA],
      insecureHTTPParser: true,
      headers: { "Accept-Encoding": "identity", "User-Agent": "Tyde annual tide table sync" },
      signal: AbortSignal.timeout(timeoutMs),
    }, (response) => {
      const status = response.statusCode ?? null;
      if (status !== 200 || !response.headers["content-type"]?.startsWith("application/pdf")) {
        response.resume();
        reject(new Error(`CHM PDF download failed with HTTP ${status ?? "unknown"}`));
        return;
      }
      const chunks = [];
      let size = 0;
      response.on("data", (chunk) => {
        size += chunk.length;
        if (size > 20_000_000) {
          response.destroy(new Error("CHM tide PDF exceeded the 20 MB limit"));
          return;
        }
        chunks.push(chunk);
      });
      response.on("end", () => {
        const pdf = Buffer.concat(chunks);
        if (pdf.subarray(0, 4).toString() !== "%PDF") {
          reject(new Error("CHM response is not a PDF"));
          return;
        }
        resolve(pdf);
      });
      response.on("error", reject);
    });
    request.on("error", reject);
  });
}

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
