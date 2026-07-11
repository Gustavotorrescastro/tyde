# Tyde Comando Web

Centro de comando territorial do Recife construído com React, TypeScript, Vinext, MapLibre e Cloudflare Workers.

## Comandos

```bash
npm install
npm run data:territory
npm run data:sync
npm run dev
npm run lint
npm test
```

`data:territory` baixa, normaliza e valida a malha oficial dos bairros. `data:sync` é o atalho do escopo territorial e atualiza somente essa malha. A fotografia epidemiológica tem o comando separado `data:epidemiology` e não é consultada pelo fluxo territorial.

## Experiência

- mapa operacional escuro focado exclusivamente no Recife;
- 94 bairros em geometrias `MultiPolygon`, agrupados nas RPAs 1 a 6;
- divisores territoriais, rótulos de bairros, destaque da seleção e filtro visual por RPA;
- busca, lista territorial e detalhes de área, RPA e microrregião;
- filtros de dengue e chikungunya com indicador do Recife em escala municipal;
- rotas via OSRM usando geolocalização ou origem definida manualmente no mapa;
- zoom, visão geral, localização, navegação externa e links de emergência funcionais;
- animações suaves com alternativa para `prefers-reduced-motion`;
- layout responsivo para desktop, tablet e celular.

## Escala dos dados

A malha territorial é armazenada localmente em `app/recife-neighborhoods.json`. Ela contém códigos e nomes únicos para os 94 bairros, as RPAs 1 a 6, microrregiões, áreas e o bbox do Recife.

Os dados de dengue e chikungunya permanecem na escala municipal disponível no InfoDengue. Eles contextualizam o Recife como um todo e não são atribuídos individualmente aos bairros. As cores territoriais representam as RPAs.

## Fontes e serviços

- Prefeitura do Recife — Portal de Dados Abertos: limites, nomes, RPAs, microrregiões e áreas dos bairros, sob licença ODbL;
- InfoDengue/Fiocruz: indicadores municipais de dengue e chikungunya por semana epidemiológica;
- OpenStreetMap e CARTO: mapa-base e atribuição cartográfica;
- OSRM: cálculo de rotas terrestres;
- Google Maps: abertura opcional da navegação externa.

Nenhuma chave de API é necessária para executar a experiência atual.
