import corpus from "./corpus.json" with { type: "json" };

export type RagSource = {
  id: string;
  title: string;
  url: string;
  excerpt: string;
  score: number;
};

type Document = { id: string; title: string; url: string; content: string };
type Chunk = { id: string; document: Document; text: string; length: number; terms: Map<string, number> };

const documents = corpus.documents as Document[];
const STOPWORDS = new Set(
  "a ao aos as com da das de do dos e em eu ela ele eles elas esta este esse essa foi foram já meu minha na nas no nos o os ou para pela pelo por qual quais que se sem ser sua suas seu seus um uma uns umas você vocês".split(" "),
);

const EXPANSIONS: Record<string, string[]> = {
  fornecedor: ["ferramenta", "candidato", "escolher"],
  escolhido: ["escolher", "escolha", "decisao"],
  custara: ["custo", "preco", "cotacao"],
  custo: ["preco", "cotacao", "cenario"],
  saude: ["sanitarios", "payloads"],
  dados: ["payloads"],
  mensagens: ["texto", "contato", "comunicacao"],
  nomes: ["nome", "contato"],
  csv: ["arquivo", "conteudo"],
  oficial: ["institucional", "validacao"],
  oficiais: ["institucional", "validacao"],
  risco: ["prioridade", "diagnostico"],
  atencao: ["visibilidade", "input"],
  ativa: ["qualificado", "elegiveis"],
  ativas: ["qualificado", "elegiveis"],
};

function tokenize(value: string): string[] {
  return (value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").match(/[a-z0-9_]{3,}/g) ?? [])
    .filter((term) => !STOPWORDS.has(term));
}

function makeChunks(document: Document): Chunk[] {
  const lines = document.content.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const result: Chunk[] = [];
  for (let start = 0; start < lines.length; start += 3) {
    const text = lines.slice(start, start + 6).join(" ");
    const tokens = tokenize(text);
    const terms = new Map<string, number>();
    for (const token of tokens) terms.set(token, (terms.get(token) ?? 0) + 1);
    result.push({ id: `${document.id}:${start}`, document, text, length: tokens.length, terms });
  }
  return result;
}

const chunks = documents.flatMap(makeChunks);
const averageLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0) / Math.max(chunks.length, 1);
const documentFrequency = new Map<string, number>();
for (const chunk of chunks) {
  for (const term of chunk.terms.keys()) documentFrequency.set(term, (documentFrequency.get(term) ?? 0) + 1);
}

function idf(term: string) {
  const count = documentFrequency.get(term) ?? 0;
  return Math.log(1 + (chunks.length - count + 0.5) / (count + 0.5));
}

function queryWeights(question: string) {
  const weights = new Map<string, number>();
  for (const term of tokenize(question)) {
    weights.set(term, 1);
    for (const related of EXPANSIONS[term] ?? []) {
      if (!weights.has(related)) weights.set(related, 0.55);
    }
  }
  return weights;
}

export function retrieve(question: string, limit = 6): RagSource[] {
  const weights = queryWeights(question);
  if (!weights.size) return [];
  const scored = chunks.map((chunk) => {
    let score = 0;
    for (const [term, weight] of weights) {
      const frequency = chunk.terms.get(term) ?? 0;
      if (!frequency) continue;
      score += weight * idf(term) * (frequency * 2.2) /
        (frequency + 1.2 * (0.25 + 0.75 * chunk.length / averageLength));
    }
    const titleTerms = new Set(tokenize(chunk.document.title));
    for (const [term, weight] of weights) {
      if (titleTerms.has(term)) score += weight * idf(term) * 0.24;
    }
    return { chunk, score };
  }).filter((item) => item.score > 0);

  const chosen: typeof scored = [];
  const perDocument = new Map<string, number>();
  const uncovered = new Set(weights.keys());
  while (chosen.length < limit && scored.length) {
    scored.sort((a, b) => {
      const adjusted = (item: typeof a) => item.score +
        [...uncovered].reduce((sum, term) => sum + (item.chunk.terms.has(term) ? idf(term) * (weights.get(term) ?? 0) * 0.35 : 0), 0);
      return adjusted(b) - adjusted(a);
    });
    const index = scored.findIndex((item) => (perDocument.get(item.chunk.document.id) ?? 0) < 2);
    if (index < 0) break;
    const [item] = scored.splice(index, 1);
    chosen.push(item);
    perDocument.set(item.chunk.document.id, (perDocument.get(item.chunk.document.id) ?? 0) + 1);
    for (const term of item.chunk.terms.keys()) uncovered.delete(term);
  }

  return chosen.map(({ chunk, score }) => ({
    id: chunk.id,
    title: chunk.document.title,
    url: chunk.document.url,
    excerpt: chunk.text.slice(0, 1100),
    score: Math.round(score * 100) / 100,
  }));
}

export const ragCorpusInfo = {
  title: corpus.collection,
  snapshotDate: corpus.snapshotDate,
  documentCount: documents.length,
};
