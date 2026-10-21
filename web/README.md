# TYDE — Inteligência territorial para o Recife

Workspace territorial para apoiar a priorização preventiva nos 94 bairros do Recife. O produto organiza saneamento, chuva, maré e histórico epidemiológico, declara a escala e a idade de cada dado e transforma o conjunto em uma fila operacional provisória.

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

`npm start` gera a versão Next.js e abre a prévia local em `http://localhost:3000`. Esse comando serve os arquivos CSS e JavaScript corretamente no Windows. `data:territory` baixa, normaliza e valida a malha oficial dos bairros. `data:sync` atualiza essa malha. A fotografia epidemiológica continua disponível separadamente em `data:epidemiology` para integrações futuras.

## Experiência

- V2 operacional como entrada principal;
- mapa navegável com modos de prioridade, saneamento, chuva e histórico epidemiológico;
- 94 bairros oficiais, agrupados nas RPAs 1 a 6;
- fila de atenção baseada em déficit de saneamento, chuva acumulada e histórico epidemiológico;
- explicação dos fatores do índice para o bairro selecionado;
- indicação explícita de snapshot desatualizado, escala geográfica e limitações;
- próximos passos orientativos, sem diagnóstico ou alerta oficial;
- fallback do mapa com timeout, modo degradado e nova tentativa;
- temas claro e escuro com transição visual suave;
- layout responsivo para desktop, tablet e celular.

## Escala e estado dos dados

A malha armazenada em `app/recife-neighborhoods.json` é oficial e contém os 94 bairros, RPAs, microrregiões, áreas e o bbox do Recife.

O ranking é uma **triagem relativa e provisória**, não um diagnóstico, previsão de doença ou alerta oficial. A chuva é consultada diretamente na APAC ao abrir o painel e a cada cinco minutos. Somente estações com leitura de até duas horas são usadas; se a APAC falhar, a V2 preserva o último snapshot e mostra que ele envelheceu. A API pública indica `LIVE` ou `FALLBACK_SNAPSHOT` em `metadata.rainfallStatus`.

O saneamento é do Censo 2022 e o histórico epidemiológico cobre os conjuntos publicados de 2021 a 2025. O workflow `sync-neighborhood-data.yml` consulta diariamente as fontes oficiais, valida os 94 bairros e publica um ciclo versionado. Ele deve estar habilitado no GitHub para que o deploy incorpore os novos ciclos. A maré é calculada para o horário atual a partir da tábua oficial de 2026.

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
