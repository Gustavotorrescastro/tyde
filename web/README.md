# TYDE — Inteligência territorial para o Recife

Workspace territorial para apoiar a priorização preventiva nos oito Distritos Sanitários do Recife, com visualização secundária dos 94 bairros. O produto organiza saneamento, chuva, maré e histórico epidemiológico, declara a escala e a idade de cada dado e transforma o conjunto em uma fila operacional provisória.

O repositório mantém a V1 clássica e a V2 operacional. A V2 é a tela inicial e enfatiza rastreabilidade, qualidade dos dados, justificativa do ranking e próximos passos orientativos.

## Comandos

```bash
npm install
npm run data:territory
npm run data:sync
npm start
npm run lint
npm test
```

`npm start` gera a versão Next.js e abre a prévia local em `http://localhost:3000`. Esse comando serve os arquivos CSS e JavaScript corretamente no Windows. `data:territory` baixa e valida as malhas oficiais de bairros e distritos, além dos 94 vínculos bairro–distrito. `data:sync` atualiza as malhas e os indicadores por bairro. A fotografia epidemiológica continua disponível separadamente em `data:epidemiology` para integrações futuras.

## Experiência

- V2 operacional como entrada principal;
- mapa navegável com modos de prioridade, saneamento, chuva e histórico epidemiológico;
- oito Distritos Sanitários como visão inicial, com alternância e exploração dos 94 bairros oficiais;
- fila de atenção baseada em déficit de saneamento, chuva acumulada e histórico epidemiológico;
- explicação dos fatores do índice para o território selecionado;
- indicação explícita de snapshot desatualizado, escala geográfica e limitações;
- próximos passos orientativos, sem diagnóstico ou alerta oficial;
- fallback do mapa com timeout, modo degradado e nova tentativa;
- temas claro e escuro com transição visual suave;
- layout responsivo para desktop, tablet e celular.

## Escala e estado dos dados

A malha armazenada em `app/recife-neighborhoods.json` é oficial e contém os 94 bairros, RPAs, microrregiões, áreas e o bbox do Recife.

As malhas `app/recife-districts.json` e `app/recife-districts-map.json` vêm do [GeoJSON oficial dos Distritos Sanitários](https://dados.recife.pe.gov.br/dataset/09ae25d3-7330-4fff-af57-9e9191a4c2f6/resource/8d43533d-100b-4de2-9b08-65703d910320). A [tabela oficial de vinculação](https://dados.recife.pe.gov.br/dataset/09ae25d3-7330-4fff-af57-9e9191a4c2f6/resource/d8d649d6-5bf7-44af-9686-436162766037) associa cada um dos 94 bairros a um distrito, mas troca quase todos os vínculos dos distritos VII e VIII. O sincronizador reconcilia esses bairros com a [relação publicada pela Secretaria de Saúde](https://www2.recife.pe.gov.br/servico/localizacao-das-usf) e com a malha GeoJSON: VII tem 13 bairros e VIII tem Cohab, Ibura e Jordão. Também resolve explicitamente os nomes “Sítio dos Pintos - São Brás” e “Cohab - Ibura de Cima” usados na malha de bairros.

Os indicadores distritais são derivados dos bairros vinculados: população e registros epidemiológicos são somados; coberturas de saneamento são ponderadas pelo número de domicílios; a chuva interpolada nos bairros é ponderada por suas áreas; e a taxa epidemiológica é recalculada com a população distrital. A chuva distrital continua sendo estimativa espacial, não medição direta no distrito. A API `/api/public/districts` expõe esses dados e a metodologia, enquanto `/api/public/neighborhoods` preserva a escala original. A hipótese de priorização, os indicadores e os pesos ainda dependem de validação com a Prefeitura.

O ranking é uma **triagem relativa e provisória**, não um diagnóstico, previsão de doença ou alerta oficial. A chuva é consultada diretamente na APAC ao abrir o painel e a cada cinco minutos. Somente estações com leitura de até duas horas são usadas; se a APAC falhar, a V2 preserva o último snapshot e mostra que ele envelheceu. A API pública indica `LIVE` ou `FALLBACK_SNAPSHOT` em `metadata.rainfallStatus`.

O saneamento é do Censo 2022 e o histórico epidemiológico cobre os conjuntos publicados de 2021 a 2025. O workflow `sync-neighborhood-data.yml` consulta diariamente as fontes oficiais, valida os 94 bairros e publica um ciclo versionado. Ele deve estar habilitado no GitHub para que o deploy incorpore os novos ciclos. A maré é calculada para o horário atual a partir da tábua oficial de 2026.

A investigação dos distritos inicia com todos os bairros de 2023 e 2024 já carregados a partir das cópias agregadas em `data/civil-defense-2023.json` e `data/civil-defense-2024.json`, obtidas dos [CSVs oficiais da Defesa Civil do Recife](https://dados.recife.pe.gov.br/dataset/registro-de-atendimentos-da-defesa-civil) em 28/10/2026. A consulta online dos dois anos atualiza os dados em segundo plano, sem bloquear a abertura do painel. As cópias contêm apenas código do bairro e contagens por tipo, sem endereços ou registros individuais; o painel identifica quando usa essa cópia.

## Integrações previstas

- APAC: chuva acumulada e condição hidrológica;
- CEMADEN: estações pluviométricas e hidrológicas;
- Recife Dados Abertos: Defesa Civil, abrigos e infraestrutura;
- Ministério da Saúde: sinal epidemiológico municipal;
- CHM: previsão de maré do Porto do Recife;
- SISAGUA: qualidade da água.

## Fontes atuais

- Prefeitura do Recife — Portal de Dados Abertos: limites, nomes, RPAs, microrregiões, áreas dos bairros e histórico epidemiológico;
- IBGE — Censo 2022: população e características domiciliares por bairro;
- APAC/SIRH — chuva acumulada por estação, interpolada e armazenada como snapshot;
- CHM — tábua oficial de maré do Porto do Recife para 2026;
- OpenStreetMap: mapa-base e atribuição cartográfica.

Nenhuma chave de API é necessária para executar o protótipo atual.
