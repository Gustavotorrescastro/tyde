# TYDE — Rede Bairros Autocuidadores

Interface territorial para monitorar uma rede demonstrativa de sensores físicos de baixo custo nos 94 bairros do Recife. O produto conecta leituras hiperlocais de lixo, esgoto e nível da água ao conceito do **Semáforo de Saúde Única**, apoiando a prevenção de arboviroses, leptospirose e doenças diarreicas agudas.

A proposta é co-desenvolvida por ARIES, CESAR School, Secretaria de Saúde do Recife e moradores.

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

- mapa único para acompanhar simultaneamente todos os sensores da rede;
- 94 bairros oficiais, agrupados nas RPAs 1 a 6;
- nós demonstrativos de lixo e obstrução, saneamento e esgoto, e nível da água;
- conectividade dos sensores via cenário ESP32, LoRa e gateways instalados em Upinhas e USFs;
- marcadores e bairros classificados somente por severidade leve, moderada ou grave;
- Semáforo de Saúde Única separado, com estados regular, arboviroses, leptospirose e DDA;
- lista de prioridade baseada em severidade dos marcadores, histórico epidemiológico, ameaça climática e condição hidrológica;
- filtros por doença, RPA e busca territorial;
- painel do sensor selecionado com leitura, bateria, último pacote e caminho da rede Mesh;
- laterais recolhíveis e redimensionáveis, com mapa adaptável ao espaço disponível;
- temas claro e escuro com transição visual suave;
- cruzamento conceitual com pluviometria da APAC, tábua de marés do Porto do Recife e vulnerabilidade do e-SUS;
- layout responsivo para desktop, tablet e celular.

## Escala e estado dos dados

A malha armazenada em `app/recife-neighborhoods.json` é oficial e contém os 94 bairros, RPAs, microrregiões, áreas e o bbox do Recife.

As leituras dos sensores, estados do semáforo e pontuações de propensão sanitária são **demonstrativas**. Elas são geradas de forma determinística no frontend para validar a experiência enquanto os dispositivos e conectores reais ainda não estão disponíveis. A interface identifica essa condição explicitamente.

## Arquitetura prevista

- sensores mecânicos de lixo e obstrução em ecobarreiras e grades;
- sensores de condutividade elétrica para saneamento e esgoto;
- sensores de nível para água de canais e alagamentos;
- microcontroladores ESP32 e comunicação Mesh por LoRa;
- gateways LoRaWAN conectados à infraestrutura institucional de saúde;
- integração futura com APAC, Porto do Recife, e-SUS e bases municipais.

## Fontes atuais

- Prefeitura do Recife — Portal de Dados Abertos: limites, nomes, RPAs, microrregiões e áreas dos bairros, sob licença ODbL;
- OpenStreetMap e CARTO: mapa-base e atribuição cartográfica.

Nenhuma chave de API é necessária para executar o protótipo atual.
