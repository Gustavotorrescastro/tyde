# Tyde

**O risco antes do impacto.**

Tyde é uma base visual e funcional para inteligência climática, sanitária e comunitária. O protótipo transforma chuva, vulnerabilidade territorial, sinais de saúde e reportes de moradores em risco explicável, alertas e ações acompanháveis.

## O que já funciona

- mapa territorial interativo com seis bairros fictícios e quatro camadas de leitura;
- cenários de tempo estável, chuva intensa e pós-enchente;
- risco recalculado por região e explicação dos principais fatores;
- orientações personalizadas e central de alertas;
- reporte comunitário em três etapas, com foto, localização e protocolo;
- persistência dos novos reportes no navegador;
- fila operacional com busca, filtros e avanço de status;
- experiência responsiva para desktop e celular;
- dados locais simulados, sem exigir chaves de API.

## Executar

Com as dependências já instaladas neste workspace:

```bash
npm run dev
```

O endereço local é exibido no terminal. Se as dependências precisarem ser restauradas, execute `npm run setup` uma única vez.

## Estrutura

- `web/app/page.tsx`: experiência e interações do protótipo;
- `web/app/data.ts`: base territorial determinística e motor de risco explicável;
- `web/app/globals.css`: sistema visual e responsividade;
- `web/public`: identidade e imagens originais;
- `web/tests`: validações do produto renderizado.

Todos os bairros, alertas e indicadores exibidos são demonstrativos e não representam uma cidade real.
