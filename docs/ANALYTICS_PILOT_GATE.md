# Analytics Tyde: prioridades e gate do piloto

Referência: **Plano de Implementação de Analytics**, **Métricas e Eventos de Analytics** e **Decisões Pendentes da Equipe** da pasta `atualizações 06/11`. Estado revisto no repositório em 09/11/2026. O contrato e a interface continuam candidatos até deliberação da equipe.

| Prioridade | Itens | Estado após esta implementação | Próxima condição |
| --- | --- | --- | --- |
| P0 | BL-00: demonstração delimitada de utilidade | Roteiro abaixo pronto; nenhuma tarefa institucional executada | Escolher tarefa e profissional autorizado; sem acesso, somente walkthrough sintético N0 |
| P0 | BL-01: pergunta e população elegível | Pergunta candidata documentada abaixo | Equipe aprovar decisão apoiada, superfície, ambiente e elegíveis |
| P0 | BL-02: pessoa, conta e membership | Inventário técnico abaixo; sem roster/conta confiável | Equipe definir identidade e fonte autoritativa ou aprovar piloto sem métricas de conta |
| P0 | BL-03: finalidade e governança | Gate abaixo preparado; coleta real bloqueada | Responsáveis aprovar finalidade, aviso, acesso, retenção, exclusão e desligamento |
| P0 | BL-04: catálogo V2 | IDs e gatilhos de QA ligados a transições reais | Revisar semântica/escopo após decisão BL-01 |
| P1 | BL-05: contrato e versão | Validação v1 e enums no código | Aprovação de dono, privacidade, depreciação e fonte de identidade |
| P1 | BL-06: fornecedor e rota de dados | Prova local sintética de agregação, sem fornecedor | Escolher candidatos e provar API/export, custo, região e limites |
| P1 | BL-07/08: instrumentação e spans | Gatilhos locais em modo QA explícito, sem envio; visibilidade/checkpoint | Autorizar coleta e infraestrutura antes de ligar transporte real |
| P1 | BL-09: reconciliação | Casos sintéticos automatizados de overlay, hidden, abas, semana, sessão, resultado e lacuna | Revisar política de qualidade e acrescentar prova do fornecedor escolhido |
| P2 | BL-10/11/12: métricas, painel e jornadas | Agregados e seis módulos demonstrados com fixture; produção sem dados | Roster, fonte, queries e acesso aprovados; hipótese observada só com dado real |
| P2 | BL-13: contribuição institucional | Campo de follow-up abaixo preparado | Tarefa real autorizada e confirmação de profissional |
| P3 | BL-14: revisão de produto | Registro de hipótese abaixo preparado | Padrão observado, explicações rivais e decisão do grupo |

## BL-00: ficha para uma tarefa

Preencher apenas com dados autorizados e necessários. Um walkthrough com dados artificiais fica classificado como N0.

| Campo | Preenchimento pela equipe |
| --- | --- |
| Pergunta e decisão de trabalho | Pendente |
| Responsável institucional e autorização | Pendente |
| Território/recorte e período adequados | Pendente |
| Fontes, data de referência e limitações | Pendente |
| Processo atual: entradas, passos, saída e trabalho residual | Pendente |
| Mesmo caso na Tyde: ranking, mapa, fontes e investigação | Pendente |
| Divergências e explicações rivais | Pendente |
| Leitura do profissional: acrescentou, confirmou, contradisse, não ajudou ou inconclusivo | Pendente |
| Próximo passo, decisor e acompanhamento | Pendente |
| Nível de alegação sustentado: N0, N1, N2 ou N3 | N0 até haver evidência autorizada |

## BL-01: hipótese inicial para deliberação

**Pergunta candidata:** ao priorizar um território para investigação, quais recursos da V2 são usados e onde o fluxo se interrompe? **Decisão candidata:** revisar a entrada pelo ranking, a explicação das fontes ou o fluxo de investigação. **População elegível:** ainda não definida. Ações qualificadas candidatas: seleção territorial, abertura de fila/fontes/investigação e início de ação local. Exposição visível é medida separada. Nenhum clique demonstra que a decisão institucional melhorou.

## BL-02/03: identidade e governança

O repositório contém leitura de cabeçalhos de autenticação ChatGPT em `web/app/chatgpt-auth.ts`; isso não define participantes do piloto, conta institucional, membership histórico nem roster elegível. Não há fonte autoritativa de associação pessoa–conta identificada para Analytics. Distrito ou bairro consultado não pode preencher essa lacuna.

Antes de qualquer transporte de eventos reais, registrar e revisar:

- finalidade e perguntas priorizadas; responsável pelo tratamento e revisores técnicos;
- população elegível, identidade pseudônima autorizada, conta e validade do membership, ou escopo explicitamente sem conta;
- aviso aos participantes, minimização, ambientes QA/demo/piloto e separação de tráfego interno;
- acesso por papel, exportações, região, retenção, exclusão, desligamento e resposta a incidentes;
- prova de que o proxy de autenticação não aceita cabeçalhos de identidade forjados pelo cliente;
- fornecedor/coletor escolhido, contrato, credenciais server-side e teste sintético de consulta/exportação.

Até essas decisões, não publicar taxa de adoção, retorno por pessoa/conta, jornada individual identificada nem resultado institucional. Zero observado e ausência de medição devem continuar distintos.

## BL-12/14: registro de hipótese para uso futuro

| Campo | Valor inicial |
| --- | --- |
| Expectativa, fonte e data | Ranking orienta a entrada na investigação; matriz documental de 06/11/2026 |
| Padrão observado, N, janela, versão e qualidade | Não medido |
| Explicações rivais | Demonstração, comparação exploratória, navegação para conferir fontes, fricção |
| Contraevidência e dado que separaria as explicações | Pendente |
| Próximo teste contextual autorizado | Walkthrough BL-00 |
| Decisão provisória, responsável e revisão | Inconclusivo; responsáveis pendentes |
