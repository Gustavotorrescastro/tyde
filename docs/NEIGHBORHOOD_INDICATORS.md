# Indicadores padronizados por bairro

## Contrato territorial

A chave territorial é o código do bairro na malha oficial do Recife. A sincronização falha se não produzir exatamente os mesmos 94 códigos do GeoJSON versionado ou se qualquer bairro ficar sem população, saneamento, chuva ou histórico epidemiológico.

Cada ficha declara a granularidade e o estado do dado. A maré é propositalmente municipal/portuária; os demais indicadores são de bairro ou uma interpolação espacial explicitamente identificada.

## 1. Índice de saneamento básico

Fonte: IBGE, Censo Demográfico 2022, Agregados por Bairros.

O **Índice Tyde de cobertura de saneamento** não é apresentado como um índice oficial do IBGE. Ele é a média simples de três percentuais domiciliares:

1. abastecimento principal por rede geral (`V00111` dividido pela soma de `V00111` a `V00118`);
2. esgotamento adequado — rede geral/pluvial ou fossa séptica/filtro ligada à rede (`V00309 + V00310`, dividido pela soma de `V00309` a `V00316`);
3. coleta de lixo domiciliar ou por caçamba do serviço de limpeza (`V00397 + V00398`, dividido pela soma de `V00397` a `V00402`).

Os três componentes também permanecem visíveis na ficha para que o número composto seja auditável.

## 2. Índice pluviométrico

Fonte: APAC/SIRH, camada “Chuva acumulada — 24 h”.

A sincronização e a rota ao vivo mantêm estações de Recife com leitura válida e idade máxima de duas horas. A rota consulta a APAC ao abrir o painel e a cada cinco minutos, com cache de cinco minutos no servidor. Para o centro geométrico de cada bairro:

- se houver estação a menos de 150 metros, usa a leitura direta;
- nos demais casos, calcula IDW com potência 2 sobre as quatro estações mais próximas;
- registra estação mais próxima, distância, horários mais antigo e mais recente e lista de estações utilizadas.

O resultado é mostrado em milímetros acumulados nas últimas 24 horas e é rotulado como interpolação, não como medição instalada no bairro.
Se a APAC falhar ou publicar menos de três estações recentes, o painel mantém o último snapshot e sinaliza sua idade; a API pública identifica o fallback em `metadata.rainfallStatus`.

## 3. Altura da maré

Fonte: Centro de Hidrografia da Marinha, tábua anual mais recente disponível para o Porto do Recife.

O sincronizador consulta o PDF oficial diariamente, identifica o ano impresso na tábua, extrai os eventos de preamar e baixa-mar e valida todos os dias do ano, incluindo 29 de fevereiro em anos bissextos. Até a edição do ano corrente ser publicada, mantém a última edição anual válida. Entre dois extremos, a aplicação usa uma meia onda cossenoidal para estimar a altura no horário da fotografia de dados.

Todos os bairros exibem a mesma referência do Porto do Recife, o mesmo datum da Carta Náutica 902 e o próximo extremo previsto. A aplicação não inventa diferenças de maré por bairro.

## 4. Histórico epidemiológico

Fonte: Portal de Dados Abertos do Recife, recursos anuais de Dengue, Chikungunya e Zika de 2021 a 2025.

A sincronização solicita ao CKAN somente `NM_BAIRRO` e `ID_AGRAVO`; nenhum campo individual é armazenado. Antes de contar, cada registro é validado pelo código do agravo:

- Dengue: `A90`;
- Chikungunya: `A92.0` (normalizado para `A920`);
- Zika: `A928`.

O recurso publicado como “Casos confirmados de Zika 2021” contém `ID_AGRAVO = A92.0`. Por isso, seus 17.664 registros são excluídos e a lacuna aparece na interface e nos metadados. Variações inequivocamente identificáveis (por exemplo, `CAMPO GRANE` → `CAMPO GRANDE`) usam uma tabela explícita e versionada de aliases. Nomes externos, truncados ou ambíguos continuam excluídos; não há associação automática por similaridade textual.

A ficha mostra contagens agregadas, divisão por agravo, período e uma média anual descritiva por 100 mil habitantes usando a população do Censo 2022. Esses valores não representam diagnóstico, incidência clínica validada ou risco atual.

## 5. Ranking de prioridades

O **Índice Operacional Tyde 1.0** é uma triagem relativa e provisória, não um risco sanitário. Para cada bairro:

- `D = 100 - índice de saneamento`: déficit absoluto de cobertura, entre 0 e 100;
- `R = min(chuva 24 h / 50 mm, 1) × 100`: pressão pluviométrica em escala absoluta; 50 mm é um parâmetro provisório e versionado;
- `H`: média entre os percentis midrank da taxa anual de registros por 100 mil habitantes e do volume total de registros. A combinação evita que somente a taxa de um bairro muito pequeno domine a ordem;
- `Prioridade = 0,50 × D + 0,30 × R + 0,20 × H`.

A ordenação usa a precisão completa e arredonda apenas o número exibido. As etiquetas “Top 20%”, “20–50%” e “Demais” descrevem posição relativa, não níveis de alerta.

A maré fica fora do cálculo e aparece como contexto municipal: a referência do Porto do Recife é igual para todos e não deve criar uma diferença territorial inexistente. No futuro, ela só poderá diferenciar bairros quando houver uma camada validada de exposição hidráulica local.

Os pesos e a referência de chuva precisam de validação institucional antes de orientar decisões automáticas. A lacuna documentada de Zika 2021 permanece uma limitação do componente histórico.

## Atualização e validação

```bash
npm --prefix web run data:sync
npm --prefix web run lint
npm --prefix web test
```

O sincronizador seleciona diariamente o arquivo de população e o de saneamento mais recentes no diretório oficial do IBGE, descobre os recursos ativos de epidemiologia e atualiza bairros e distritos pela API CKAN. Também reavalia os arquivos anuais da Defesa Civil, publica somente anos com registros válidos daquele ano e extrai a tábua anual mais recente do CHM. A atualização da tábua requer Python com as dependências de `web/scripts/requirements-data.txt`.

O sincronizador interrompe a geração quando encontra cobertura territorial incompleta, população inválida, menos de três estações pluviométricas recentes ou ausência dos campos necessários nos recursos epidemiológicos. O arquivo anual da Defesa Civil que não contém registros daquele ano é descartado, mesmo quando publicado no catálogo com o nome do ano.

A rotina em `.github/workflows/sync-neighborhood-data.yml` executa o ciclo diariamente às 08:17 UTC (05:17 no Recife durante o horário UTC−3) e publica um novo ciclo somente após lint, typecheck, testes unitários e testes de navegador passarem. O workflow precisa estar habilitado e as alterações desta revisão precisam chegar ao repositório remoto para que as novas integrações passem a ser sincronizadas automaticamente.
