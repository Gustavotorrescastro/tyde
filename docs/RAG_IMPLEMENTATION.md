# RAG documental da Tyde

## O que foi implementado

O assistente em `/assistant` responde às perguntas de seis perspectivas de trabalho usando os dez documentos da pasta [atualizações 06/11](https://drive.google.com/drive/folders/1sx5X_uvNn71PHCPKzeLglOcUsoPs-pYz). O corpus completo foi capturado em `web/lib/rag/corpus.json`, com título, ID e URL de cada fonte. O pacote representa o estado documental de **06/11/2026**; não inclui dados territoriais em tempo real nem substitui a leitura do código atual.

Fluxo: pergunta e persona → normalização/expansão limitada de termos → janelas de seis linhas com sobreposição → ranqueamento BM25 e diversidade entre documentos → até seis trechos enviados à Responses API → resposta estruturada → validação dos IDs de fonte → resposta e links no navegador. O modelo recebe instrução para recusar fatos que os trechos não sustentem e para tratar os documentos como dados, sem seguir instruções neles.

Em produção, tanto a página quanto a API exigem uma lista de e-mails autorizados e um proxy de autenticação confiável. A chave OpenAI permanece no servidor; a chamada usa `store: false`. O histórico de perguntas fica apenas no estado da página, sem persistência pelo RAG. Os trechos recuperados são enviados ao provedor de geração quando a pessoa faz uma consulta.

## Configuração

1. Copiar `web/.env.example` para `web/.env.local` e preencher `OPENAI_API_KEY`. O modelo padrão é `gpt-6-luna`; `TYDE_RAG_MODEL` permite trocar o modelo.
2. No diretório `web`, iniciar a aplicação e abrir `/assistant`. No Windows, a prévia com Next (`npx next dev -p 3101`) é a alternativa já usada no projeto quando `vinext dev` falha.
3. Antes de habilitar em produção, configurar `TYDE_RAG_ALLOWED_EMAILS` com e-mails separados por vírgula. Definir `TYDE_RAG_TRUSTED_AUTH_PROXY=1` **somente após** verificar que o proxy descarta cabeçalhos `oai-authenticated-*` recebidos do cliente e injeta identidade autenticada. Sem essas duas condições, página e API retornam 404 em produção.

O corpus está versionado neste repositório privado. Revisar o acesso ao repositório antes de replicar, publicar ou exportar o código, pois o JSON contém o texto integral dos documentos.

## Atualização do corpus

`npm run rag:sync` baixa os dez DOCX pelos IDs existentes no corpus e extrai os parágrafos/tabelas. Exige `GOOGLE_DRIVE_ACCESS_TOKEN` com acesso de leitura a esses arquivos. A atualização é atômica: se um arquivo falhar ou for extraído parcialmente, o corpus anterior permanece. Revisar o diff, a data e os links depois da sincronização. A `snapshotDate` registra a data de referência do pacote e não muda automaticamente.

## Verificação

- `npm run test:rag`: extração DOCX, integridade do corpus, recuperação das perguntas de persona, contrato da chamada de geração e validação de citações com resposta simulada.
- `npm run typecheck`, `npm run lint` e `npm run build`: integração com a aplicação.
- Um teste real com OpenAI exige uma chave configurada. Na ausência dela, a página informa indisponibilidade e a API responde 503; não é tratada como resposta gerada.

O conjunto inicial de perguntas e os critérios estão em [TYDE_PERSONAS_RAG_TESTS_2026-11-10.md](TYDE_PERSONAS_RAG_TESTS_2026-11-10.md). A recuperação lexical pode perder paráfrases ou relações entre documentos. As fontes mostradas são as passagens selecionadas pelo modelo, não uma prova automática de que cada frase esteja correta; revisar respostas antes de uso institucional.
