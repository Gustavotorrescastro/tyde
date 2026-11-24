# Tyde — Inteligência territorial do Recife

Painel territorial cuja V2 apresenta os oito Distritos Sanitários como visão principal e mantém os 94 bairros oficiais como visualização secundária. Quatro indicadores são apresentados:

- índice de saneamento básico;
- índice pluviométrico (chuva acumulada em 24 horas);
- altura da maré de referência do Porto do Recife;
- histórico epidemiológico agregado de 2021 a 2025.

O mapa permite alternar entre prioridade, saneamento, chuva, histórico epidemiológico e maré. A aplicação não atribui doença, diagnóstico ou risco epidemiológico atual a um território.

O painel lateral também oferece um ranking de prioridade operacional relativa, com fórmula e pesos visíveis, além da ficha do território selecionado. A maré municipal é mostrada como contexto e não altera a ordenação. A hipótese, as variáveis e os pesos do ranking ainda aguardam validação com a Prefeitura.

## Fontes e escala

- saneamento: Censo Demográfico 2022 do IBGE, em escala de bairro;
- chuva: estações APAC/CEMADEN, interpoladas para cada bairro por IDW;
- maré: tábua de maré 2026 do CHM para o Porto do Recife, referência única para toda a cidade;
- epidemiologia: registros dos conjuntos de Dengue, Chikungunya e Zika do Portal de Dados Abertos do Recife, agregados apenas por bairro.
- distritos: malha oficial e tabela de vinculação bairro–Distrito Sanitário do Portal de Dados Abertos do Recife; indicadores distritais derivados dos bairros vinculados.

A metodologia, as variáveis usadas e as lacunas conhecidas estão em [docs/NEIGHBORHOOD_INDICATORS.md](docs/NEIGHBORHOOD_INDICATORS.md).

## Executar

A instrumentação de produto da V2 está preparada para Supabase e permanece desligada até a configuração. O contrato, as limitações das métricas e o passo a passo estão em [docs/ANALYTICS_SUPABASE.md](docs/ANALYTICS_SUPABASE.md).

```bash
npm run setup
npm run dev
```

Para sincronizar a malha e o contexto territorial:

```bash
npm --prefix web run data:sync
```

Para validar a versão de produção:

```bash
npm test
```

Para rodar também a checagem de código, tipos e os fluxos no navegador:

```bash
npm --prefix web run lint
npm --prefix web run typecheck
npm --prefix web run test:e2e
```

O workflow [`.github/workflows/ci.yml`](.github/workflows/ci.yml) executa essas verificações em cada push para `main` e em pull requests direcionados à `main`. Os testes de navegador usam Chromium e simulam a indisponibilidade da leitura de chuva, sem depender da APAC para passar. O sincronizador diário valida o mesmo conjunto antes de publicar dados, pois commits gerados pelo `GITHUB_TOKEN` não iniciam outro workflow de `push`.

## Estrutura principal

- `web/app/page.tsx`: entrada da V2 por distrito e V1 clássica por bairro;
- `web/app/components/InteractiveMap.tsx`: mapa, camadas e pop-up dos quatro indicadores;
- `web/app/components/PriorityRanking.tsx`: ranking interativo e metodologia resumida;
- `web/app/recife-neighborhoods.json`: GeoJSON dos 94 bairros;
- `web/app/recife-districts.json`: GeoJSON dos oito Distritos Sanitários e seus bairros vinculados;
- `web/app/neighborhood-context.json`: fotografia versionada dos indicadores por bairro;
- `web/app/tide-2026.json`: eventos oficiais de maré extraídos da tábua do CHM;
- `web/scripts/sync-neighborhood-context.mjs`: sincronização, validação e agregação das fontes;
- `web/scripts/extract-tide-table.py`: extrator verificável da tábua anual de maré;
- `web/lib/priority-ranking.js`: cálculo versionado do índice operacional;
- `web/tests`: contratos de dados, regressões e renderização.
