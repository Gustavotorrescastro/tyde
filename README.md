# Tyde Comando

**Recife em vigilância territorial.**

Tyde é um painel de página única para autoridades, centrais de regulação e equipes de saúde e resgate. A experiência concentra a malha oficial dos 94 bairros do Recife, suas 6 Regiões Político-Administrativas (RPAs), contexto epidemiológico municipal e ferramentas operacionais de navegação e resposta.

## O que funciona

- mapa escuro e interativo, inspirado em centrais de monitoramento, construído com MapLibre;
- 94 bairros do Recife em polígonos locais, com divisores territoriais e nomes no mapa;
- cores, legenda e filtros para as RPAs 1 a 6;
- busca por bairro, seleção territorial e painel com área, RPA e microrregião;
- filtros de dengue e chikungunya com leitura epidemiológica do município do Recife;
- rotas via OSRM a partir da geolocalização autorizada ou de uma origem escolhida no mapa;
- controles de zoom, visão geral do Recife, localização e navegação externa;
- canais funcionais para SAMU, Bombeiros, Defesa Civil e CIEVS PE;
- movimentos suaves no mapa e respeito à preferência de redução de movimento.

Os limites, nomes, RPAs e microrregiões vêm do Portal de Dados Abertos da Prefeitura do Recife. Os indicadores do InfoDengue têm escala municipal e não são distribuídos artificialmente entre bairros; as cores do mapa identificam RPAs, não risco epidemiológico por bairro.

## Executar

```bash
npm run setup
npm run dev
```

Para sincronizar somente a malha territorial usada neste escopo:

```bash
npm --prefix web run data:sync
```

A atualização epidemiológica permanece disponível separadamente em `npm --prefix web run data:epidemiology` e não é acionada pelo fluxo territorial.

Para validar a versão de produção:

```bash
npm test
```

## Estrutura

- `web/app/page.tsx`: painel e interações territoriais;
- `web/app/components/InteractiveMap.tsx`: mapa, camadas, seleção, geolocalização e rotas;
- `web/app/recife-neighborhoods.json`: GeoJSON local dos 94 bairros;
- `web/scripts/sync-recife-neighborhoods.mjs`: sincronização e validação da malha oficial;
- `web/app/epidemiology.json`: fotografia epidemiológica usada no painel;
- `web/app/globals.css`: sistema visual, animações e responsividade;
- `web/tests`: verificações da renderização, da malha e dos controles.
