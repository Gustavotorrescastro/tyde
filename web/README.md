# Tyde Comando Web

Centro de comando epidemiológico de Pernambuco construído com React, TypeScript, Vinext, MapLibre e Cloudflare Workers.

## Comandos

```bash
npm install
npm run data:sync
npm run dev
npm run lint
npm test
```

O painel roda com a malha municipal de Pernambuco armazenada localmente, indicadores municipais sincronizados do InfoDengue/Fiocruz e totais estaduais do boletim SES-PE/CIEVS. Nenhuma chave de API é necessária.

## Experiencia

- mapa interativo de Pernambuco com zoom, clique e limites municipais em polígonos;
- filtros para dengue e chikungunya com prioridade por município;
- rotas operacionais via OSRM a partir da localização autorizada ou origem definida no mapa;
- indicadores compactos, ação recomendada e hub de emergência;
- layout de página única adaptado para desktop, tablet e celular.

## Fontes

- InfoDengue/Fiocruz: dados municipais de dengue e chikungunya por semana epidemiológica.
- SES-PE/CIEVS: Informe Epidemiologico Arboviroses SE 01 a 26/2026, publicado em 08/07/2026.
- IBGE: base municipal de Pernambuco.
