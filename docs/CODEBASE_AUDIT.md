# Auditoria inicial da base de código

**Projeto:** Tyde — Rede Bairros Autocuidadores  
**Data da auditoria:** 2026-07-12 (America/Sao_Paulo)  
**Commit auditado:** `b96f3e3` (`main`, alinhado a `origin/main`)  
**Estado do worktree antes da auditoria:** limpo

## Resumo executivo

O repositório já continha um protótipo frontend funcional e visualmente consistente, com mapa MapLibre, a malha oficial dos 94 bairros do Recife, filtros, ranking territorial e marcadores de sensores demonstrativos. A arquitetura de deploy existente suporta duas trilhas: Next.js na Vercel e Vinext/Vite em Cloudflare Workers/Sites.

O protótipo, porém, não possuía backend de domínio, APIs ativas, persistência, ingestão de telemetria, motor de risco verificável, máquina de estados do Semáforo de Saúde Única, operação offline, integrações ambientais, firmware ou fluxos de manutenção/intervenção. Sensores, leituras, conectividade e fatores de risco eram gerados por hashes no cliente. As cores do suposto semáforo representavam doenças, e não os estados operacionais `GREEN`, `YELLOW`, `RED`, `FAULT` e `MANUAL` exigidos pelo projeto.

O baseline original foi preservado e validado antes de qualquer implementação. Instalação, lint, typecheck, testes e os dois builds passaram.

## Arquitetura encontrada

```text
C:\Tyde
├── package.json                 # orquestrador npm e detecção Next na Vercel
├── vercel.json                  # deploy Next.js da aplicação em web/
└── web/
    ├── app/
    │   ├── page.tsx             # dashboard cliente monolítico
    │   ├── layout.tsx           # metadata e shell App Router
    │   ├── components/
    │   │   └── InteractiveMap.tsx
    │   ├── recife-neighborhoods.json
    │   ├── epidemiology.json
    │   └── pernambuco-municipios.json
    ├── db/                      # adapter Drizzle/D1, schema vazio
    ├── examples/d1/             # exemplo isolado, fora da aplicação
    ├── scripts/                 # sincronizadores territoriais e epidemiológicos
    ├── tests/                   # smoke SSR e testes estruturais
    ├── worker/                  # entrada Cloudflare/Vinext
    └── .openai/hosting.json     # Sites, sem D1 ou R2 ativos
```

### Stack

- Node.js `>=22.13.0` (auditado com `v22.15.1`) e npm `10.9.2`;
- Next.js `16.2.6`, App Router, React `19.2.6`, TypeScript `5.9.3`;
- Vinext `0.0.50`, Vite `8.0.13` e Cloudflare Workers/Sites;
- MapLibre GL `5.24.0` e GeoJSON local;
- CSS próprio e ícones Lucide;
- Drizzle ORM preparado para SQLite/D1, mas sem tabelas nem banco configurado;
- Vercel para `next build`; Cloudflare/Sites para `vinext build`.

Não foram encontrados Docker, CI, filas, cache de domínio, broker MQTT, WebSocket, firmware, PlatformIO, Arduino, ESP-IDF, Supabase, Postgres/PostGIS ou outro backend.

## Inventário e classificação

| Área | Estado inicial | Evidência e observação |
|---|---|---|
| Frontend | Parcialmente pronto, funcional, reutilizável | `web/app/page.tsx`; filtros, temas, painéis e ranking funcionam |
| Mapa | Parcialmente pronto, reutilizável | `InteractiveMap.tsx`; MapLibre, seleção, hover, camadas e sensores |
| Malha territorial | Pronta e validada | `recife-neighborhoods.json`; 94 bairros, 6 RPAs, bbox, fonte e licença |
| Sincronização territorial | Pronta | Script valida geometria, códigos, RPAs, áreas e bbox |
| Sensores | Mockados/hardcoded | Gerados deterministicamente por hash no frontend |
| Leituras | Mockadas | Sem `observedAt`, qualidade, sequência, origem ou persistência |
| Risco | Mockado/hardcoded | Fatores derivados de hash e pesos fixos `35/25/20/20` |
| Semáforo | Incompatível | Cores significam doenças; não há máquina de estados operacional |
| Epidemiologia | Parcialmente pronta, desconectada | Snapshot InfoDengue municipal existe, mas não era consumido pela UI |
| APAC | Ausente | Nenhum provider, job ou snapshot |
| Maré | Ausente | Nenhum provider, interpolação ou fallback |
| Open-Meteo | Ausente | Nenhum provider; previsão não integrada |
| Dados Recife saúde | Ausente | Apenas a malha territorial é integrada |
| Mosqlimate | Ausente | Sem provider |
| Dados institucionais/e-SUS | Ausente | Sem importação agregada; nenhum dado pessoal encontrado |
| Backend/API | Ausente | Não havia `web/app/api`; API de notas está somente em `examples/` |
| Banco/ORM | Template inativo | `web/db/schema.ts` vazio, D1 nulo, sem migrations SQL |
| Autenticação | Parcial e inativa | Helper de headers ChatGPT não era usado; sem RBAC |
| Jobs/filas/cache | Ausentes | Apenas scripts manuais de sincronização |
| IoT/MQTT/HTTP | Ausente | ESP32/LoRa/gateways só eram citados na documentação |
| Offline | Ausente | Sem buffer, sincronização, persistência local ou fallback do mapa-base |
| Energia | Mockada | Somente um número sintético de bateria no marcador |
| Firmware/hardware | Ausente | Nenhum código, teste ou referência de firmware |
| Manutenção/calibração | Ausente | Sem modelo, fluxo ou alerta |
| Intervenções | Ausente | Sem modelo, workflow ou histórico |
| Testes | Parciais | 3 testes: SSR, integridade GeoJSON e regex sobre código-fonte |
| Deploy | Parcialmente pronto | Vercel e Cloudflare/Sites já configurados; nenhum banco/broker |
| Documentação | Parcial/desatualizada | Dois READMEs; sem a documentação operacional solicitada |
| Protótipo estático | Duplicado/abandonado | `web/tyde-export.html`, não importado nem testado |
| Dados de Pernambuco | Abandonados no fluxo atual | 185 municípios não usados pelo dashboard territorial |

## Funcionalidades prontas e preserváveis

1. Malha oficial dos 94 bairros, com códigos, nomes, RPAs, microrregiões, áreas, bbox e proveniência.
2. Sincronizador territorial com validações estruturais.
3. MapLibre e as camadas de bairros, seleção, rótulos e marcadores.
4. Sanitização de HTML dos popups do mapa.
5. Filtros, seleção territorial, ranking, tema claro/escuro e painéis redimensionáveis.
6. Tokens visuais, responsividade básica, foco visível e suporte a redução de movimento.
7. Snapshot municipal do InfoDengue, com fonte e granularidade explícitas.
8. Pipeline Vinext/Cloudflare Sites e pipeline Next.js/Vercel.
9. Testes de integridade da malha territorial.

## Inconsistências e problemas encontrados

- A interface exibia 214 sensores, 190 online e 14 offline, mas o gerador produzia 190 `online`, 10 `attention` e 14 `offline`; o filtro “online” tratava 200 como ativos.
- “84 semáforos acionados” era a contagem de bairros sintéticos não verdes, sem dispositivos ou transições reais.
- O README afirmava que dados simulados estavam identificados, mas leituras e contadores pareciam monitoramento real.
- O README da raiz citava OSRM, geolocalização, canais operacionais e uso epidemiológico ausentes na tela atual.
- O snapshot epidemiológico real não era usado; o fator epidemiológico exibido era fabricado por hash.
- Não existia painel de detalhe do sensor, apesar da documentação afirmar o contrário.
- O ponto central do bbox, com offsets artificiais, colocou 12 de 214 marcadores fora do bairro atribuído.
- O mapa-base e os glyphs dependiam de CARTO/OpenStreetMap/OpenMapTiles, sem fallback visual offline.
- O mapa não tinha alternativa por teclado; popups dependiam de mouse.
- Os redimensionadores tinham `role="separator"`, mas não suporte por teclado nem valores ARIA.
- Tipografia operacional usava tamanhos entre 6,5 px e 9 px em vários locais.
- Logs de desenvolvimento estavam versionados.
- O bundle cliente incluía aproximadamente 1,9 MB de GeoJSON e aproximadamente 1 MB de MapLibre.
- O teste original validava principalmente strings e regex sobre o código, não regras de domínio ou interações.

## Baseline executado

Todos os comandos abaixo foram executados antes da implementação:

| Verificação | Resultado |
|---|---|
| `npm ci` | passou; 21 pacotes instalados na raiz |
| `npm --prefix web ci` | passou; 533 pacotes instalados |
| `npm --prefix web run lint` | passou, sem erros |
| `npm --prefix web exec -- tsc --noEmit` | passou, sem erros |
| `npm test` | passou; build Vinext e 3/3 testes |
| `npm --prefix web run vercel-build` | passou; `next build` e TypeScript concluídos |
| migrations/seeds | não aplicável; schema vazio e nenhum seed existente |

O `vinext build` emitiu apenas aviso de chunk maior que 500 kB. O `next build` classificou `/` como renderização dinâmica por causa do uso de `headers()` na geração de metadata.

### Auditoria de dependências

- raiz: 2 vulnerabilidades moderadas, todas em dependências de desenvolvimento;
- `web`: 16 alertas totais (1 baixo, 9 moderados, 6 altos);
- dependências de produção de `web`: 2 vulnerabilidades moderadas, nenhuma alta ou crítica.

Não foi aplicado `npm audit fix --force`, pois ele poderia introduzir atualizações incompatíveis sem relação com o escopo funcional.

## Segurança e privacidade iniciais

- Nenhuma chave, token, certificado, `.env` real ou dado pessoal foi encontrado.
- Não há dados individualizados de saúde; o snapshot epidemiológico é municipal/agregado.
- O helper de autenticação protege o parâmetro de retorno contra redirecionamento aberto, mas não estava conectado ao dashboard.
- Não havia autenticação de dispositivo, proteção contra replay, rate limit, RBAC, auditoria ou autorização de comandos.

## Partes que serão reutilizadas

- Next.js, React, TypeScript, Vinext, Vite e as configurações de deploy;
- MapLibre, estilos, camadas e interação territorial;
- GeoJSON oficial e scripts de sincronização;
- estrutura visual de três áreas e design system existente;
- snapshot municipal InfoDengue, sem inventar granularidade de bairro;
- Drizzle/D1 como ponto de extensão, sem tornar o hardware ou banco obrigatório para a demonstração;
- testes territoriais existentes.

## Partes a refatorar ou substituir

- separar tipos de domínio do componente MapLibre;
- substituir hashes de risco por motor determinístico, configurável e explicável;
- substituir `HealthSignal` por estados operacionais de semáforo;
- substituir contadores fixos por métricas derivadas;
- adicionar proveniência e rótulo `SIMULATED` às leituras demonstrativas;
- usar pontos de instalação válidos e mantê-los dentro do polígono do bairro;
- transformar o componente cliente monolítico em módulos de domínio e componentes reutilizáveis;
- conectar a epidemiologia real somente como contexto municipal;
- criar adapters para fontes externas e fallbacks explícitos.

## Riscos técnicos

1. **Persistência multi-runtime:** D1 é natural para Sites/Cloudflare, mas não é nativo na Vercel. O domínio precisa funcionar sem banco e permitir adapter persistente sem quebrar os dois builds.
2. **Offline cartográfico:** a malha e os sensores são locais, mas tiles raster não são. O modo offline precisa manter a operação e oferecer base visual degradada.
3. **Semântica sanitária:** sensores ambientais não diagnosticam doenças. A UI e as regras devem falar em risco operacional, nunca em detecção de patógenos.
4. **Granularidade:** InfoDengue/Mosqlimate municipal não pode ser apresentado como dado de bairro.
5. **Oscilação:** um semáforo sem hysteresis, debounce e tempo mínimo pode gerar alertas instáveis.
6. **Segurança IoT:** comandos e telemetria reais exigirão credenciais por dispositivo, TLS, sequência, timestamp e proteção contra replay.
7. **Dados públicos instáveis:** APAC, maré e portais municipais podem mudar formato ou ficar indisponíveis; providers precisam expor estado e fallback.
8. **Bundle:** carregar toda a malha no cliente continuará sendo um custo relevante até uma etapa posterior de otimização.

## Plano baseado no código real

### Checkpoint 1 — auditoria e preservação

- registrar esta auditoria;
- manter framework, mapa, dados territoriais, design e deploy;
- preservar o baseline verde.

### Checkpoint 2 — núcleo de domínio

- criar tipos IoT e protocolo de telemetria;
- criar simulador com cenários normal, atenção, risco elevado, falha, offline e recuperação;
- implementar validação/deduplicação de leituras;
- implementar motor de risco configurável e explicável;
- implementar máquina de estados com hysteresis, debounce, tempo mínimo e `FAULT`/`MANUAL`;
- adicionar testes unitários do domínio.

### Checkpoint 3 — experiência demonstrável

- integrar o domínio ao dashboard preservado;
- exibir semáforo virtual, confiança, motivos, fontes e detalhe do ponto;
- atualizar mapa, KPIs e histórico por cenário;
- adicionar banner e controles de demonstração;
- identificar estado simulado, offline, bateria baixa e falha sem depender apenas de cor.

### Checkpoint 4 — fontes e APIs

- criar interface comum de providers;
- integrar snapshot real InfoDengue com granularidade municipal;
- adicionar adapters/fallbacks para Open-Meteo, APAC e maré;
- criar painel de saúde das fontes;
- expor APIs internas de leitura, risco, semáforo, integrações e demonstração, com validação.

### Checkpoint 5 — edge, offline e operação

- implementar buffer offline e sincronização demonstrável;
- documentar e criar firmware de referência independente do build principal;
- representar energia, heartbeat, manutenção e calibração;
- criar modelos/fluxos demonstrativos de intervenção.

### Checkpoint 6 — robustez e entrega

- reforçar autorização de endpoints administrativos e segurança de dispositivo;
- completar documentação de arquitetura, IoT, LGPD, operação e deploy;
- executar lint, typecheck, testes e os dois builds;
- registrar limitações, fallbacks e próximos passos no relatório final.

## Arquivos alterados durante a auditoria

- `docs/CODEBASE_AUDIT.md` — novo; único arquivo criado nesta fase.

Nenhum arquivo funcional foi alterado antes da conclusão desta auditoria.
