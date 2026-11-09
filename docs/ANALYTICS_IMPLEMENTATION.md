# Product Analytics: implementação inicial

Base documental: pasta **atualizações 06/11** no Google Drive, consultada em 09/11/2026. Baseline conferido antes da alteração: `main` em `ec158011aafc321c87fc4f86663b222702937029`.

## Entregue neste passo

- Contrato candidato v1 em `web/lib/analytics/contract.ts`: telas, overlays, features, nomes de eventos, enums, escopo do resultado e validador que rejeita campos inesperados. Input bruto, coordenadas, nomes de território, CSV, contato e texto livre não fazem parte do esquema.
- Agregador determinístico em `web/lib/analytics/aggregate.ts`: deduplicação por `event_id`, sessão de 30 minutos por ator autorizado ou aba, atividade qualificada, pareamento de tentativa/resultado por `action_id`, união de checkpoints entre abas do mesmo ator, separação dos contextos de overlay, divisão de exposição entre semanas locais, member-minutes versus relógio único e funil coletivo de conta separado da jornada individual. Nenhum intervalo perdido é interpolado.
- Fixture artificial em `web/lib/analytics/synthetic-fixture.ts` e testes de reconciliação em `web/tests/analytics.test.mjs`.
- Gatilhos da V2 conectados a um modo QA explícito (`?analytics_qa=1`) em desenvolvimento: eventos ficam apenas em `window.__TYDE_ANALYTICS_QA_EVENTS__`, em memória, sem envio, exportação ou persistência. Erros de validação vão a `window.__TYDE_ANALYTICS_QA_ERRORS__` sem interromper a interface. O modo normal e produção não registram esse fluxo. `web/scripts/verify-analytics-qa.mjs` percorre seleção, overlays, Ações, Metas, Comunicação e CSV inválido e verifica que textos privados não entram no payload.
- Painel próprio em `/analytics`, com os seis módulos da especificação. O modo normal mostra ausência de dados. Em desenvolvimento, `?fixture=1` mostra somente o exemplo artificial, identificado de forma persistente. O servidor prepara o agregado; o browser não recebe credencial de fornecedor nem eventos brutos.
- Em produção, a rota só existe se `TYDE_ANALYTICS_ALLOWED_EMAILS` contiver uma lista de e-mails autorizados separados por vírgula. A autenticação é a identidade de ChatGPT já disponibilizada pelo ambiente e a comparação é feita no servidor. Sem lista configurada, a rota retorna 404; um usuário autenticado fora da lista vê “Sem permissão”.

## Estado e limites

Não há transporte, armazenamento, fornecedor, API de ingestão ou consulta de dados reais. O QA local é volátil e opcional; não é piloto. O painel não apresenta o exemplo artificial em produção. A autenticação de ChatGPT não foi adotada como identidade analítica de participantes e nenhum território é tratado como conta. Taxas de adoção, retorno e afirmações de valor institucional ficam indisponíveis sem elegíveis, associação autorizada, janela completa e evidência contextual.

Antes de conectar dados reais, a implantação deve comprovar que o proxy de autenticação remove cabeçalhos `oai-authenticated-*` enviados pelo cliente e injeta apenas identidade verificada. Um cabeçalho HTTP isolado não constitui prova de autenticação.

A visualização sintética verifica o formato e cálculos básicos; não representa jornada observada. A sessão de 30 minutos, o fuso `America/Recife` e o vocabulário v1 são propostas, conforme o pacote documental. A linha “Esperado × observado” é apenas uma hipótese candidata; não persiste descoberta nem decisão.

## Próximas decisões para habilitar um piloto

1. Escolher a primeira tarefa/decisão, população elegível e escopo de features (D1, D6, D13; BL-00/01/04).
2. Definir identidade, associação pessoa–conta, roster, finalidade, aviso, retenção, acesso, exclusão e desligamento (D2, D3, D7; BL-02/03).
3. Aprovar o contrato, dono/revisores, semana/fuso, ambiente e política de qualidade (D4, D5, D10, D12; BL-05/08/09).
4. Provar com eventos sintéticos a rota de captura, consulta, exportação, custo e autenticação server-side do fornecedor ou coletor escolhido (D8/09; BL-06).
5. Após autorização, ligar os gatilhos QA já presentes na V2 a um transporte aprovado, calcular métricas de população e ligar o dashboard ao agregado autorizado (BL-07/10/11/12). Os registros de Ações, Metas e Comunicação permanecem `browser_local` até existir integração compartilhada verificável.

O BL-00 pode avançar sem telemetria mediante tarefa e acesso apropriados. Um walkthrough sintético permanece N0; alegações N1–N3 dependem de confirmação contextual e institucional separada.

O estado item a item, a ficha BL-00 e as decisões necessárias estão em `docs/ANALYTICS_PILOT_GATE.md`.

## Verificação

`npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:unit` e `node --experimental-strip-types --test tests/analytics.test.mjs` em `web/`. Para QA de gatilhos com o servidor Next local em `http://localhost:3101`, executar `node scripts/verify-analytics-qa.mjs`.

Prévia local validada com `npx next dev -p 3101`: `/analytics` exibe ausência de dados e `/analytics?fixture=1` exibe a fixture somente em desenvolvimento. No ambiente Windows desta revisão, `npm run dev` (`vinext dev`) retornou 500 com `Console.createTask method is not implemented` tanto em `/` quanto em `/analytics`; o build `vinext build` concluiu. Esse erro de runtime de desenvolvimento precisa ser tratado separadamente antes de usar a prévia vinext.
