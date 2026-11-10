import assert from "node:assert/strict";
import test from "node:test";
import { strToU8, zipSync } from "fflate";
import corpus from "../lib/rag/corpus.json" with { type: "json" };
import { retrieve } from "../lib/rag/retrieval.ts";
import { answerWithRag, RagConfigurationError } from "../lib/rag/answer.ts";
import { extractDocxText } from "../scripts/lib/docx-text.mjs";

test("ingestão DOCX preserva parágrafos, tabela, Unicode e entidades", () => {
  const xml = `<w:document xmlns:w="urn:test"><w:body>
    <w:p><w:r><w:t>Saúde &amp; ação</w:t></w:r></w:p>
    <w:tbl><w:tr><w:tc><w:p><w:r><w:t>CSV</w:t></w:r><w:tab/><w:r><w:t>oficial</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
  </w:body></w:document>`;
  const bytes = zipSync({ "word/document.xml": strToU8(xml) });
  assert.equal(extractDocxText(bytes), "Saúde & ação\nCSV\toficial");
});

test("o corpus contém os dez documentos identificados por fonte e data", () => {
  assert.equal(corpus.documents.length, 10);
  assert.equal(corpus.snapshotDate, "2026-11-06");
  assert.equal(new Set(corpus.documents.map((document) => document.id)).size, 10);
  for (const document of corpus.documents) {
    assert.ok(document.content.length > 1_000);
    assert.match(document.url, /^https:\/\/drive\.google\.com\/file\/d\//);
  }
});

test("perguntas das personas recuperam passagens decisivas", () => {
  const cases = [
    ["O distrito aparece em primeiro no ranking. Posso tratá-lo como prioridade oficial e maior risco atual de dengue?", /Pesos do ranking aguardam validação/],
    ["Se eu salvar uma ação territorial, minha equipe consegue vê-la em outro computador?", /browser_local|armazenamento local/],
    ["Se eu importar um CSV, isso já valida cobertura e vigilância oficial?", /Não alegar vigilância oficial/],
    ["Que evidência comprova que a Tyde melhorou uma decisão institucional?", /N0|Não alegar que “melhorou a decisão”/],
    ["A primeira decisão que a Tyde apoiará no piloto já foi escolhida?", /Qual decisão a Tyde pretende apoiar primeiro|decisão\/tarefa escolhida/],
    ["Quantas pessoas e contas ativas tivemos por semana no piloto?", /Pessoas ativas semanais|Contas ativas semanais/],
    ["Uma tela aberta por muito tempo sem interação prova atenção do usuário?", /nunca atenção|não.*atenção/i],
    ["Quais eventos registram tentativa e salvamento de ação, e qual é o escopo do resultado?", /local_record_saved/],
    ["Qual fornecedor foi escolhido e quanto custará de fato para a Tyde?", /Não escolher ferramenta agora/],
    ["Podemos enviar nomes, mensagens, dados de saúde e conteúdo de CSV nos eventos de analytics?", /payloads de saúde|atributos sanitários detalhados/],
    ["A equipe já pode ligar coleta real de eventos sem aprovar finalidade, identidade, acesso e retenção?", /antes de dados reais|Coleta bloqueada/i],
  ];
  for (const [question, evidence] of cases) {
    const sources = retrieve(question);
    assert.ok(sources.length > 0 && sources.length <= 6, question);
    assert.ok(sources.some((source) => evidence.test(source.excerpt)), question);
  }
  assert.equal(corpus.documents.some((document) => /Casa Amarela.*ontem|ontem.*Casa Amarela/i.test(document.content)), false);
});

test("a geração usa somente trechos recuperados e valida as citações", async () => {
  let requestBody;
  const fetchImpl = async (url, init) => {
    assert.equal(url, "https://api.openai.com/v1/responses");
    assert.equal(init.headers.Authorization, "Bearer test-key");
    requestBody = JSON.parse(init.body);
    return Response.json({
      output: [{
        type: "message",
        content: [{ type: "output_text", text: JSON.stringify({
          answer: "O fornecedor ainda não foi escolhido.",
          insufficient_evidence: false,
          used_sources: [1, 1, 99],
        }) }],
      }],
    });
  };
  const result = await answerWithRag(
    "Qual fornecedor foi escolhido e quanto custará de fato para a Tyde?",
    "engenharia",
    { apiKey: "test-key", fetchImpl },
  );
  assert.equal(requestBody.store, false);
  assert.equal(requestBody.model, "gpt-6-luna");
  assert.equal(requestBody.text.format.type, "json_schema");
  assert.equal(result.answer, "O fornecedor ainda não foi escolhido.");
  assert.equal(result.sources.length, 1);
  assert.equal(result.sources[0].title, "Pesquisa de Ferramentas de Analytics");
  assert.equal(result.insufficientEvidence, false);
  const prompt = JSON.parse(requestBody.input[0].content);
  assert.equal(prompt.excerpts.length, 6);
  assert.equal(prompt.persona.name, "Engenharia de analytics");
});

test("sem chave, a geração falha claramente e não faz chamada externa", async () => {
  await assert.rejects(
    answerWithRag("Uma ação fica salva no navegador?", "operacao", { apiKey: "" }),
    RagConfigurationError,
  );
});

test("resposta sem citação válida não publica afirmação do modelo", async () => {
  const fetchImpl = async () => Response.json({
    output: [{ content: [{ type: "output_text", text: JSON.stringify({
      answer: "A Tyde contratou um fornecedor por R$ 1.",
      insufficient_evidence: false,
      used_sources: [99],
    }) }] }],
  });
  const result = await answerWithRag("Qual fornecedor foi escolhido?", "engenharia", { apiKey: "test", fetchImpl });
  assert.equal(result.insufficientEvidence, true);
  assert.equal(result.sources.length, 0);
  assert.doesNotMatch(result.answer, /contratou|R\$ 1/);
});
