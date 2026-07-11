# Tyde Comando

**Pernambuco em vigilância.**

Tyde é um painel territorial de página única para autoridades, centrais de regulação e equipes de saúde e resgate. A experiência concentra a base geográfica de Pernambuco, sinais epidemiológicos, prioridade regional, rede de suporte e orientações de resposta.

## O que funciona

- malha geográfica oficial do IBGE com 185 recortes territoriais de Pernambuco;
- marcadores interativos classificados como críticos, moderados ou leves;
- filtros de dengue, chikungunya, leptospirose e SRAG;
- fila territorial ordenada por prioridade e busca por região;
- orientação operacional personalizada para cada marcador selecionado;
- hub com SAMU, Bombeiros, Defesa Civil, CIEVS PE e unidades de suporte;
- camadas de prioridade, doenças e suporte;
- experiência responsiva, acessível e sem dependência de serviços externos.

Os indicadores epidemiológicos são demonstrativos e não representam a situação real do estado.

## Executar

```bash
npm run dev
```

Para validar a versão de produção:

```bash
npm test
```

## Estrutura

- `web/app/page.tsx`: painel e interações operacionais;
- `web/app/pernambuco-municipios.json`: base geográfica local;
- `web/app/globals.css`: sistema visual, animações e responsividade;
- `web/public/og.png`: imagem social criada para o projeto;
- `web/tests`: verificações da experiência renderizada.
