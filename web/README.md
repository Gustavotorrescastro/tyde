# TYDE — Inteligência territorial para o Recife

Workspace territorial para apoiar a priorização preventiva nos 94 bairros do Recife. O produto organiza saneamento, chuva, maré e histórico epidemiológico, declara a escala e a idade de cada dado e transforma o conjunto em uma fila operacional provisória.

O repositório mantém duas experiências selecionáveis: a V1 clássica e a V2 operacional. A V2 é a tela inicial e enfatiza rastreabilidade, qualidade dos dados, justificativa do ranking e próximos passos orientativos.

## Comandos

```bash
npm install
npm run data:territory
npm run data:sync
npm run dev
npm run lint
npm test
```

`data:territory` baixa, normaliza e valida a malha oficial dos bairros. `data:sync` atualiza essa malha. A fotografia epidemiológica continua disponível separadamente em `data:epidemiology` para integrações futuras.

## Experiência

- botão para alternar entre a V1 e a V2 sem remover a experiência anterior;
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

O ranking é uma **triagem relativa e provisória**, não um diagnóstico, previsão de doença ou alerta oficial. O snapshot de chuva armazenado no repositório é rotulado como tal e não deve ser interpretado como tempo real. A V2 mostra a data observada e preserva o último dado válido quando a origem não pode ser atualizada.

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
