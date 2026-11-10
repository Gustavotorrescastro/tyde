import { readFile, rename, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { extractDocxText } from "./lib/docx-text.mjs";

const corpusPath = fileURLToPath(new URL("../lib/rag/corpus.json", import.meta.url));
const token = process.env.GOOGLE_DRIVE_ACCESS_TOKEN;
if (!token) throw new Error("Configure GOOGLE_DRIVE_ACCESS_TOKEN com permissão de leitura para os dez DOCX.");
const existing = JSON.parse(await readFile(corpusPath, "utf8"));
const documents = [];
for (const document of existing.documents) {
  const response = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(document.id)}?alt=media`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error(`Falha ao ler ${document.title}: HTTP ${response.status}`);
  const content = extractDocxText(await response.arrayBuffer());
  if (content.length < 1000) throw new Error(`Extração incompleta de ${document.title}`);
  documents.push({ id: document.id, title: document.title, url: document.url, content });
}
const next = { ...existing, syncedAt: new Date().toISOString(), documents };
const temporaryPath = `${corpusPath}.tmp`;
await writeFile(temporaryPath, `${JSON.stringify(next)}\n`, "utf8");
await rename(temporaryPath, corpusPath);
console.log(`Corpus atualizado: ${documents.length} documentos.`);
