import { answerWithRag, RagConfigurationError, RagGenerationError } from "../../../lib/rag/answer";
import { authorizedRagUser } from "../../../lib/rag/access";
import { findRagPersona } from "../../../lib/rag/personas";

export const runtime = "nodejs";

const noStore = { "Cache-Control": "private, no-store" };

export async function POST(request: Request) {
  const user = await authorizedRagUser();
  if (!user) return Response.json({ error: "Não encontrado" }, { status: 404, headers: noStore });
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return Response.json({ error: "Envie uma pergunta em JSON." }, { status: 415, headers: noStore });
  }
  let body: unknown;
  try {
    const raw = await request.text();
    if (raw.length > 3000) return Response.json({ error: "Pergunta muito longa." }, { status: 413, headers: noStore });
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "JSON inválido." }, { status: 400, headers: noStore });
  }
  if (!body || typeof body !== "object" || !("question" in body) || typeof body.question !== "string") {
    return Response.json({ error: "Informe uma pergunta." }, { status: 400, headers: noStore });
  }
  const question = body.question.trim();
  if (question.length < 8 || question.length > 800) {
    return Response.json({ error: "A pergunta deve ter entre 8 e 800 caracteres." }, { status: 400, headers: noStore });
  }
  const persona = "persona" in body ? findRagPersona(body.persona) : null;
  if (!persona) return Response.json({ error: "Selecione uma persona válida." }, { status: 400, headers: noStore });
  try {
    const result = await answerWithRag(question, persona.id);
    return Response.json(result, { headers: noStore });
  } catch (error) {
    if (error instanceof RagConfigurationError) {
      return Response.json({ error: error.message }, { status: 503, headers: noStore });
    }
    if (error instanceof RagGenerationError) {
      return Response.json({ error: error.message }, { status: 502, headers: noStore });
    }
    return Response.json({ error: "Não foi possível responder agora." }, { status: 500, headers: noStore });
  }
}
