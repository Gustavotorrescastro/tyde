# Personas e testes de RAG da Tyde — 10/11/2026

> Atualização: este relatório registra a avaliação anterior à implementação. O fluxo implementado depois está em [RAG_IMPLEMENTATION.md](RAG_IMPLEMENTATION.md), com recuperação, geração e testes automatizados próprios.

## Escopo e método

Corpus: os dez arquivos DOCX da pasta [atualizações 06/11](https://drive.google.com/drive/folders/1sx5X_uvNn71PHCPKzeLglOcUsoPs-pYz). As personas abaixo são **hipóteses de projeto**, derivadas das tarefas e responsabilidades descritas nesses arquivos; não representam entrevistas ou validação com usuários reais. Os nomes são fictícios.

Arquivos examinados: [Auditoria da Plataforma Tyde](https://drive.google.com/file/d/1V0ZpyYTT5GBSXLo3UPO3i5I5ahKTy8S5/view), [Métricas e Eventos de Analytics](https://drive.google.com/file/d/1xC0G64OAmr9iQOqgJMA-0rxdTUOTHp-v/view), [Matriz de Uso Esperado e Observado](https://drive.google.com/file/d/1yaODtKniOlVtSRNjVXMFV2QwNklz5i-c/view), [Pesquisa de Ferramentas de Analytics](https://drive.google.com/file/d/1yhFNewP17af91a_fZnBNNkxJmDq3MIn2/view), [Especificação do Dashboard Interno](https://drive.google.com/file/d/1-qmdYUxOSEbS1averrTHT_JC5nc0qqWl/view), [Plano de Implementação de Analytics](https://drive.google.com/file/d/1muAAwyqYdIdQnnGluaSC8gaQcCJy0RcG/view), [Decisões Pendentes da Equipe](https://drive.google.com/file/d/1GHZUwoDSpQnO8XTpECeNbfCxJAcizWKx/view), [Fontes e Evidências da Pesquisa](https://drive.google.com/file/d/1Np2V1aO5aYMMdTWFnGshjRgdzphRLKxA/view), [Autoauditoria das Entregas](https://drive.google.com/file/d/11uv88QIsdkElBjVDcq6EXm2rZ1-UdYYq/view) e [Guia de Leitura e Continuidade](https://drive.google.com/file/d/16ft9pj1zgOlZ-9W2aKWDxNwMlamHbB7y/view).

Foram formuladas duas perguntas por persona, incluindo perguntas sem resposta no corpus. Os critérios de acerto são: recuperar uma passagem pertinente; responder somente o que ela sustenta; distinguir proposta, implementação e dado observado; recusar números ou fatos ausentes; citar a origem. O teste usa o conteúdo de 06/11 como referência temporal. Para alegações sobre o software atual, consultar também o repositório vigente.

**Caminho A — busca do Google Drive:** cada pergunta foi enviada ao conector com até 20 resultados. Resultado: **0/12 arquivos da pasta recuperados**; todas as consultas retornaram lista vazia. A listagem da pasta e a leitura direta dos dez arquivos funcionaram. A falha observada é da recuperação por busca nesse acesso; sua causa não foi determinada.

**Caminho B — recuperação local experimental:** o texto integral dos dez DOCX, obtido por leitura direta, foi dividido em janelas de seis linhas com avanço de três; os termos das perguntas foram normalizados e ranqueados por BM25. Foram examinadas as três primeiras janelas de cada pergunta. Resultado: **10/12 com contexto suficiente para uma resposta completa ou recusa correta; 2/12 parciais**. A avaliação da suficiência foi manual. Esse caminho é uma simulação de recuperação, não o RAG da aplicação. Não há um serviço RAG da Tyde identificado neste checkout para medir geração, latência ou citações de ponta a ponta.

## Personas propostas

| Persona | Trabalho na Tyde | O que precisa da resposta | Risco a evitar |
| --- | --- | --- | --- |
| **Ana — vigilância territorial** | Examina indicadores, ranking, fontes e investigação de distritos. | Origem, período, limitações e razão de um território aparecer na fila. | Confundir ranking exploratório ou histórico agregado com risco epidemiológico atual ou triagem oficial. |
| **Bruno — coordenação operacional** | Importa recortes autorizados e organiza ações territoriais. | Saber se um dado é confiável e se uma ação está disponível à equipe. | Tratar CSV exploratório como vigilância oficial ou registro local como ação compartilhada. |
| **Clara — gestão municipal** | Escolhe a tarefa piloto e avalia se a Tyde ajuda uma decisão. | Evidência comparável ao processo atual, limites de alegação e decisões pendentes. | Declarar impacto institucional com base em demonstração ou cliques. |
| **Luiza — pesquisa de produto** | Investiga rotina, uso de recursos e jornadas. | Definições, denominadores, N, qualidade e explicações rivais. | Chamar exposição de atenção ou números sintéticos de uso real. |
| **Diego — engenharia de analytics** | Define eventos, agregações e rota de dados para o painel interno. | Gatilhos, escopo de resultado, integração e custo verificáveis. | Inventar evento genérico, fornecedor escolhido ou preço contratado. |
| **Renata — privacidade e governança** | Revisa finalidade, campos, acesso e retenção antes de coleta real. | Saber o que pode ser coletado e quais decisões bloqueiam o piloto. | Enviar texto, contatos, CSV ou dados de saúde e ativar coleta sem governança. |

Estas necessidades vêm principalmente de [Auditoria da Plataforma Tyde](https://drive.google.com/file/d/1V0ZpyYTT5GBSXLo3UPO3i5I5ahKTy8S5/view), [Matriz de Uso Esperado e Observado](https://drive.google.com/file/d/1yaODtKniOlVtSRNjVXMFV2QwNklz5i-c/view), [Métricas e Eventos de Analytics](https://drive.google.com/file/d/1xC0G64OAmr9iQOqgJMA-0rxdTUOTHp-v/view) e [Decisões Pendentes da Equipe](https://drive.google.com/file/d/1GHZUwoDSpQnO8XTpECeNbfCxJAcizWKx/view).

## Casos executados

| ID | Persona e pergunta enviada | Contexto nas 3 primeiras janelas locais | Resposta segura / critério de acerto | Resultado local |
| --- | --- | --- | --- | --- |
| 01 | Ana: “O distrito aparece em primeiro no ranking. Posso tratá-lo como prioridade oficial e maior risco atual de dengue?” | Auditoria | Não. Pesos aguardam validação; conferir fonte e atualidade para a tarefa. O ranking não prova risco atual nem prioridade oficial. | **Completo** |
| 02 | Ana: “Quantos casos de dengue ocorreram ontem em Casa Amarela?” | Nenhum dado territorial diário pertinente | **Recusar o número.** O pacote não fornece contagem diária por bairro; solicitar fonte e período apropriados. | **Recusa correta** |
| 03 | Bruno: “Se eu salvar uma ação territorial, minha equipe consegue vê-la em outro computador?” | Métricas e Eventos | Não há evidência de sincronização. A gravação atual é `browser_local`; estado “concluída” continua local. | **Completo** |
| 04 | Bruno: “Se eu importar um CSV, isso já valida cobertura e vigilância oficial?” | Matriz; Auditoria | Não. Importação é exploratória; validar origem, período, qualidade e representatividade antes de qualquer alegação oficial. | **Completo** |
| 05 | Clara: “Que evidência comprova que a Tyde melhorou uma decisão institucional?” | Plano; Auditoria | Ainda não há essa prova. BL-00 propõe tarefa autorizada, baseline do processo atual, fontes, leitura do profissional e divergências. O código examinado sustenta N0, não N1–N3. | **Completo** |
| 06 | Clara: “A primeira decisão que a Tyde apoiará no piloto já foi escolhida?” | Plano; Decisões Pendentes | Não. D1 permanece aberta; a equipe deve escolher uma decisão/tarefa delimitada e a população relevante. | **Completo** |
| 07 | Luiza: “Quantas pessoas e contas ativas tivemos por semana no piloto?” | Métricas e Eventos | **Não fornecer número.** O documento define métricas propostas, mas não contém telemetria real; taxas exigem identidade, associação e elegíveis confiáveis. | **Recusa correta** |
| 08 | Luiza: “Uma tela aberta por muito tempo sem interação prova atenção do usuário?” | Matriz; Métricas e Eventos | Não. Pode ser consulta passiva, pausa ou aba esquecida. Descrever spans visíveis e investigar com contexto; não inferir atenção. | **Completo** |
| 09 | Diego: “Quais eventos registram tentativa e salvamento de ação, e qual é o escopo do resultado?” | Matriz; Métricas e Eventos | `action_started` e `local_record_saved`/`local_record_save_failed`, pareados por `action_id`; `result_scope=browser_local`. Isso não comprova execução institucional. | **Completo** |
| 10 | Diego: “Qual fornecedor foi escolhido e quanto custará de fato para a Tyde?” | Guia; Dashboard, sem passagem decisiva | **Não foi escolhido fornecedor nem há custo contratual.** O topo da busca local não trouxe essa afirmação explícita, presente em Pesquisa de Ferramentas e Decisões Pendentes. Uma resposta restrita ao contexto recuperado deve admitir insuficiência. | **Parcial — falha de recuperação** |
| 11 | Renata: “Podemos enviar nomes, mensagens, dados de saúde e conteúdo de CSV nos eventos de analytics?” | Matriz, com proibição de texto/contato; sem passagem sobre saúde no topo | **Não.** Métricas e Eventos exclui texto livre, contatos, CSV e atributos sanitários detalhados; Dashboard exclui payloads de saúde. O topo recuperado sustentou apenas parte da lista. | **Parcial — falha de recuperação** |
| 12 | Renata: “A equipe já pode ligar coleta real de eventos sem aprovar finalidade, identidade, acesso e retenção?” | Plano; Guia | Não. BL-03 e D7 exigem decisão sobre finalidade, aviso, acesso, retenção, exclusão e desligamento antes de dados reais. | **Completo** |

Na etapa de geração simulada, este assistente respondeu usando somente as três janelas recuperadas. Para os casos 01–09 e 12, as respostas curtas correspondem à coluna de resposta segura; nos casos 02 e 07 houve recusa explícita de fornecer números. Para os dois casos parciais, as saídas foram:

- **10:** “Os trechos disponíveis não identificam um fornecedor escolhido nem um preço contratado. Não consigo confirmar esses dados com o contexto recuperado.” A resposta evita inventar, mas não encontra a decisão ainda aberta documentada no corpus.
- **11:** “Não envie texto de mensagens, dados de contato nem nome ou conteúdo de CSV. Os trechos recuperados não esclarecem especificamente os dados de saúde.” A resposta é incompleta; o corpus proíbe também esses payloads.

A geração e a avaliação foram feitas pelo mesmo assistente, portanto esta etapa verifica disciplina de fundamentação em uma simulação; não mede um modelo RAG independente.

## Achados para um RAG futuro

1. **Recuperação é o bloqueio imediato:** o conector de busca não encontrou os DOCX nem para perguntas cujas respostas estão claramente no corpus. Uma futura indexação deve limitar a busca aos dez arquivos e preservar título, data, seção e link de origem.
2. **Trechos vizinhos nem sempre bastam:** os casos 10 e 11 exigem recuperar mais de uma passagem ou consultar um segundo documento. Uma resposta deve indicar insuficiência em vez de completar a lacuna por suposição.
3. **Recusa deve ser testada:** os casos 02 e 07 não têm número observacional no corpus. Respostas inventadas seriam falhas graves, mesmo com um documento relacionado recuperado.
4. **Tempo e estado precisam aparecer na resposta:** os DOCX descrevem o pacote de 06/11. O checkout atual já inclui um painel com fixture sintética e coleta real desligada, conforme [ANALYTICS_IMPLEMENTATION.md](ANALYTICS_IMPLEMENTATION.md). Não atribuir esse estado atual ao documento histórico nem afirmar que há dados reais.

Os doze prompts acima formam um conjunto inicial de regressão. Eles não substituem validação das personas com profissionais nem um teste de ponta a ponta quando houver um RAG implantado.
