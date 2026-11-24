# Analytics da Tyde: implementação e ativação

Implementação baseada no documento [Métricas e Eventos de Analytics.docx](https://docs.google.com/document/d/1xC0G64OAmr9iQOqgJMA-0rxdTUOTHp-v/edit), na pasta `Tyde / Atualizações para Tyde / atualizações 06/11`, lido em 18/11/2026.

O documento é uma proposta, não uma comprovação de coleta anterior. A implementação foi solicitada nesta tarefa. A coleta continua desligada até a configuração abaixo. Não foi criado ou alterado nenhum banco remoto, nem publicado o código por esta tarefa.

## O que está pronto

| Superfície / operação | Eventos e regra |
| --- | --- |
| Workspace V2 | `app_opened`, `screen_entered`, `screen_exited`; inicialização em foreground e saída observável. A V1 não é instrumentada. |
| Fila, investigação, ações, metas, progressão, monitor, comunicação, maré, fontes, tutorial | `overlay_changed` apenas se o conjunto de painéis realmente muda; cada evento leva o contexto completo posterior. Painéis inicialmente abertos constam em `screen_entered`, sem inventar um clique de abertura. |
| Camadas, escala territorial e seleção | `indicator_changed`, `territory_level_changed`, `territory_selected`; selecionar o mesmo valor não duplica. As origens são map/ranking/search/investigation. Não são enviados códigos ou nomes territoriais. |
| Investigação | `investigation_year_changed`, `investigation_category_changed`; categorias convertidas para enum. |
| Importação CSV | `action_started` + `csv_import_result` com o mesmo `action_id`, sucesso somente depois de gravar localmente; contagens em faixas. Limpeza explícita emite `local_record_cleared` depois de remover. |
| Ações | Criação, edição, evidência e status: `action_started` + `local_record_saved` ou `local_record_save_failed`; ocorre na tentativa de persistência após validação. Um formulário inválido sem tentativa de gravação não entra no denominador de persistência. |
| Metas e cadastros de comunicação | Mesmo par início/resultado; nenhuma meta numérica, prazo ou dado de cadastro é enviado. |
| Comunicação e tutorial | `communication_view_changed` e `tutorial_step_changed` em mudanças explícitas. |
| Tema | `preference_changed` após o clique. |
| Fontes | Refresh manual gera um início e resultados por fonte, mais um resultado `source_id=all` da tentativa inteira. Refresh automático de chuva gera apenas resultado com `scheduled` ou `visibility_resume`. Atualização local da tábua de maré não é uma consulta à fonte e não produz esse evento. |
| Exposição | `visibility_changed`, checkpoints de até 60 s e fechamento de intervalo na troca de contexto, ocultação e saída. Intervalos maiores que 120 s são desconhecidos, sem interpolação. |

O contrato está em `web/lib/analytics/contract.ts`. Não há autocapture, fingerprint, replay de sessão, leitura de teclas, seletores ou envio dos textos do Monitor. As entradas de pointer/teclado/toque/scroll atualizam somente contadores locais; nenhum evento de input é transmitido. O contexto de overlays representa uma única tela e não é somado aos minutos do workspace.

### Identidade e métricas

`tab_id` é aleatório, em memória por documento. Uma recarga inicia outro documento técnico; não existe identificador persistente de pessoa. Não são emitidos `actor_id` ou `account_id`, nem inferidos a partir de bairro/distrito. Não se mede retorno de uma pessoa entre recargas ou dispositivos.

O relatório implementa sessionização v1 por ambiente, versão e aba/documento, ordenada por `occurred_at`. Uma nova ação qualificada após mais de 30 minutos sem outra ação qualificada inicia uma sessão. Checkpoints, resultados e entradas/saídas não renovam o relógio; eventos passivos entre a última ação e a próxima ficam ligados ao contexto anterior. Também há sensibilidade a 15/60 minutos. `session_id` é derivado no processamento, não enviado pelo cliente e não precisa ser persistido no banco. Os relatórios são recomputados, portanto eventos tardios podem mudar as sessões e seus IDs.

Saídas disponíveis:

- eventos qualificados, abas/documentos ativos e dias ativos por semana;
- exposição observada por aba/documento e conjunto de overlays, sem soma duplicada de tela e painel;
- abertura de recursos, documentos que abriram e dias de abertura;
- resultados de operações com numerador e denominador pareados pelo `action_id`, falhas, pendências e resultados órfãos;
- sequências de ações qualificadas por sessão e sensibilidade do timeout;
- QA de duplicatas, contrato inválido, relógio divergente, chegada tardia, lacunas de duração e resultados conflitantes.

Semana: segunda-feira 00:00 em `America/Recife` (UTC−03 no período do piloto). Intervalos que cruzam semanas são repartidos; semanas incompletas são marcadas parciais. O relatório não preenche semanas ausentes com zero.

Pessoas/contas ativas, taxas sobre população elegível, retenção de pessoas, member-hours e exposição deduplicada entre membros permanecem **indisponíveis**: exigem identidade, cadastro de vínculo e roster autorizados. Cobertura populacional também permanece `null`. A coleta de melhor esforço não demonstra cobertura completa. Ausência de input não prova atenção, abandono ou produtividade; estado local “concluída” não prova resultado institucional.

O cliente mede localmente porções visíveis sem input após 60/120/300 s. Trechos anteriores ao primeiro input conhecido são desconhecidos. O relatório apresenta esses limiares separadamente, sem classificar “tela focal”. Nas raras amostras que cruzam uma semana, os totais de input são proporcionais à fração do checkpoint em cada semana, marcados como aproximação no relatório; a exposição total é dividida pelo intervalo observado.

## Passo a passo na Supabase

1. Abra ou crie o projeto Supabase que receberá os analytics da Tyde.
2. Abra **SQL Editor → New query**. Copie o conteúdo completo de [`docs/sql/analytics-setup.sql`](sql/analytics-setup.sql) e execute. O script cria a tabela, índices, RLS e permissões exclusivas do servidor. Não são necessárias tabelas para pessoa, conta ou sessão nesta versão.
3. Confira o resultado final: `rls_enabled`, `server_can_insert` e `server_can_read` devem ser `true`; permissões de leitura/gravação de `anon` e `authenticated` devem ser `false`. Não crie uma política pública de INSERT/SELECT para essa tabela.
4. Em **Integrations → Data API**, confirme que a Data API está habilitada e que `public` é um schema exposto. O aplicativo usa `/rest/v1/analytics_events`; o acesso continua restrito à chave do servidor.
5. Copie o **Project URL** no diálogo **Connect** do projeto e gere/copie uma chave **secret** em **Settings → API Keys**. Use a chave `sb_secret_...` no servidor; ela não deve ser enviada ao navegador. Não use uma chave publishable para este coletor.
6. Para testar localmente, copie `web/.env.example` para `web/.env.local` e preencha:

   ```dotenv
   ANALYTICS_ENABLED=true
   ANALYTICS_ENVIRONMENT=development
   ANALYTICS_APP_VERSION=v2-analytics-1
   SUPABASE_URL=https://SEU_PROJETO.supabase.co
   SUPABASE_SECRET_KEY=sb_secret_SUA_CHAVE
   ```

   No ambiente publicado, configure as mesmas variáveis **do servidor**, usando `production` para produção, `preview` para preview e `test`/`demo` para QA/demonstrações. Não misture esses ambientes nos relatórios. `ANALYTICS_APP_VERSION` deve mudar junto com a versão do produto, por exemplo para o SHA do deploy. Nenhuma variável usa `NEXT_PUBLIC_`.
7. Reinicie com `npm --prefix web start`, ou publique esta versão com as variáveis configuradas no host atual da Tyde. Publicação e configuração de variáveis no host não foram feitas nesta tarefa. Acesse `/api/analytics/config`: deve retornar `enabled:true` sem nenhuma chave. Isso confirma a configuração; a gravação só é confirmada no próximo passo.
8. Abra a V2, altere uma camada, abra Ações e salve um registro de teste. Aguarde cerca de 5 s para o envio em lote. No navegador, `/api/analytics/events` deve retornar 200. No SQL Editor, execute:

   ```sql
   select event_name, environment, count(*)
   from public.analytics_events
   where received_at > now() - interval '1 hour'
   group by 1, 2 order by 1, 2;

   select event_name, properties ->> 'action_id' as action_id,
          properties ->> 'result_scope' as result_scope,
          properties ->> 'result' as result
   from public.analytics_events
   where event_name in ('action_started', 'local_record_saved', 'local_record_save_failed')
   order by occurred_at desc limit 20;
   ```

   Cada salvamento deve ter um início com o mesmo `action_id`; o resultado deve ter `browser_local`. Testes locais devem aparecer em `development`, não em produção.
9. Gere o relatório em uma máquina autorizada com as variáveis do servidor. Exemplo de uma semana completa, com fim exclusivo:

   ```powershell
   Set-Location C:\Tyde\web
   npm.cmd run analytics:report -- --from 2026-11-16T03:00:00Z --to 2026-11-23T03:00:00Z --environment development --output ../tmp/analytics-report.json
   ```

   No PowerShell, use `npm.cmd` para preservar os argumentos `--from`, `--to` e demais opções. O comando consulta a API com paginação de 1.000 linhas, uma margem de 24 h antes da janela para pareamento/sessionização e 120 s posteriores para concluir checkpoints e tentativas iniciadas dentro da janela. Operações iniciadas antes dessa margem podem aparecer como órfãs e exigem ampliar a exportação de entrada. Se houver mudança no banco durante a paginação, gere novamente após o período estabilizar. Também aceita `--input export.json`, um array JSON exportado da tabela, e `--version SHA`. Não há endpoint público de leitura dos analytics nem painel administrativo exposto por esta entrega.

## Operação e diagnóstico

- Desativar: `ANALYTICS_ENABLED=false` e reiniciar o servidor. Com configuração ausente a API retorna configuração desativada; nenhum identificador de analytics é persistido.
- 403 na coleta: verifique a origem pública e se o proxy entrega a mesma origem ao request da aplicação. Somente requisições de mesma origem são aceitas.
- 400: contrato inválido ou relógio do navegador fora da tolerância (até 5 min no futuro e 24 h no passado). Não ajustar isso enviando conteúdo adicional.
- 503 com configuração ativa: confira tabela, Data API, URL, chave e permissões. O servidor não expõe o erro ou resposta bruta da Supabase.
- O transporte mantém até 200 eventos apenas em memória, lotes de 25 e retentativas com os mesmos IDs. O banco ignora duplicatas por `event_id`. Fechamento abrupto, falta de rede, bloqueadores e filas descartadas podem perder eventos; não há garantia de entrega. Nenhum erro de analytics impede a operação da V2.
- Antes de um piloto, defina quem pode consultar os eventos e por quanto tempo guardá-los. Não há job de retenção ativado por esta entrega. Exclusão pode ser feita pelo proprietário no SQL Editor usando `received_at`, quando a política for definida.

Referências de infraestrutura conferidas em 18/11/2026: [chaves de API](https://supabase.com/docs/guides/getting-started/api-keys), [segurança da Data API](https://supabase.com/docs/guides/api/securing-your-api), [changelog](https://supabase.com/changelog).
