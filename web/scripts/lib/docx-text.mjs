import { unzipSync } from "fflate";

function decodeXml(value) {
  return value.replace(/&(#x[0-9a-f]+|#[0-9]+|amp|lt|gt|quot|apos);/gi, (_, entity) => {
    if (entity[0] === "#") {
      const numeric = entity[1].toLowerCase() === "x"
        ? Number.parseInt(entity.slice(2), 16) : Number.parseInt(entity.slice(1), 10);
      return Number.isInteger(numeric) && numeric >= 0 && numeric <= 0x10ffff
        ? String.fromCodePoint(numeric) : "";
    }
    return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[entity.toLowerCase()] ?? "";
  });
}

export function extractDocxText(bytes) {
  const archive = unzipSync(new Uint8Array(bytes));
  const documentXml = archive["word/document.xml"];
  if (!documentXml) throw new Error("DOCX sem word/document.xml");
  const xml = new TextDecoder().decode(documentXml);
  const paragraphs = [...xml.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)].map((match) =>
    [...match[1].matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\b[^>]*\/>|<w:br\b[^>]*\/>/g)]
      .map((piece) => piece[1] === undefined ? (piece[0].startsWith("<w:tab") ? "\t" : "\n") : decodeXml(piece[1]))
      .join("").trim(),
  ).filter(Boolean);
  return paragraphs.join("\n");
}
