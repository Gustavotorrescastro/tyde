# Atualização das integrações da Tyde

Checagem feita em 17/11/2026. “Última atualização” abaixo separa a data informada no catálogo da data efetiva dos registros ou arquivos usados pela aplicação.

| Integração | Fonte mais recente usada/disponível | Atualização futura informada pela fonte |
| --- | --- | --- |
| Recife CKAN — dengue, zika e chikungunya | Conjunto atualizado em 20/05/2026; recursos completos carregados pela Tyde até 2025. Não havia um trio completo de recursos de 2026. | Frequência cadastrada: trimestral. Sem data específica publicada para o próximo ciclo. |
| Recife CKAN — bairros | GeoJSON oficial dos 94 bairros atualizado em 02/03/2026. | Frequência cadastrada: anual; sem data específica. |
| Recife CKAN — distritos sanitários | Geometria e relação bairro/distrito atualizadas no conjunto em 02/03/2026. | O catálogo marca o conjunto como “Finalizado”; não informa nova atualização. |
| Recife CKAN — atendimentos da Defesa Civil | A página do conjunto informa atualização em 19/10/2026, mas isso não significa que os registros avançaram até essa data. O arquivo “Atendimentos 2025” tem 340 bytes e contém um registro datado de 06/12/2024. Os snapshots válidos mais recentes terminam em 30/12/2024: 78.741 registros reconhecidos por bairro. | Frequência cadastrada: trimestral, sem data específica. O portal ainda não publicou um arquivo anual válido de 2025. |
| IBGE — população por bairro | Arquivo básico mais recente: `Agregados_por_bairros_basico_BR_20260520.zip` (20/05/2026; valores de referência do Censo 2022). | Diretório sem previsão de próxima versão. |
| IBGE — saneamento por bairro | Arquivo relevante mais recente: `Agregados_por_bairros_caracteristicas_domicilio2_BR_20250417.zip` (17/04/2025; referência Censo 2022). É o arquivo que contém as variáveis de água, esgoto e coleta usadas no índice Tyde. | Diretório sem previsão de próxima versão. Há um arquivo de `domicilio1` datado de 21/10/2026, mas ele não contém essas variáveis e não substitui o arquivo de saneamento usado no cálculo. |
| CHM/Marinha — maré do Porto do Recife | Tábua anual oficial de 2026, com 1.411 eventos extraídos e validados. | O CHM publica tábuas anuais; em 17/11/2026 a edição de 2027 ainda não aparecia no catálogo. Não há data oficial de publicação informada. |
| APAC/SIRH — chuva acumulada em 24 h | Snapshot sincronizado em 17/11/2026 às 09:19 BRT; as leituras de estação mais recentes chegavam a 09:10 BRT. | API de observações; o painel consulta ao abrir e a cada cinco minutos. A próxima leitura depende da publicação das estações, sem calendário futuro fixo. |

## Sincronização automática

O workflow `.github/workflows/sync-neighborhood-data.yml` consulta as fontes diariamente às 08:17 UTC (05:17 em Recife no horário UTC−3). A cada ciclo:

- descobre os recursos CKAN ativos, em vez de depender de IDs fixos, e tenta novamente chamadas temporariamente instáveis;
- procura no FTP do IBGE o arquivo de população e o arquivo `domicilio2` mais recentes;
- só publica uma nova fotografia da Defesa Civil quando o arquivo contém registros válidos do ano indicado;
- baixa a tábua do CHM, identifica o ano no PDF e mantém a última tábua válida até sair a edição do ano corrente;
- valida cobertura territorial, integridade do conjunto, lint, tipagem e os testes do workflow antes de commitar os arquivos de dados.

A sincronização local de 17/11/2026 gerou 94 bairros, 8 distritos, snapshots válidos da Defesa Civil de 2023 e 2024 e a tábua CHM de 2026. A API municipal ainda não forneceu registros anuais válidos da Defesa Civil para 2025/2026; o sincronizador verifica isso diariamente.

O workflow só começa a executar essas novas etapas depois que esta revisão for publicada no repositório remoto e a ação estiver habilitada.
