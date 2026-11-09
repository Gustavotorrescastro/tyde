import Link from "next/link";
import { notFound } from "next/navigation";
import { requireChatGPTUser } from "../chatgpt-auth";
import { aggregateSyntheticEvents } from "../../lib/analytics/aggregate";
import { SYNTHETIC_EVENTS } from "../../lib/analytics/synthetic-fixture";
import "./style.css";

export const dynamic = "force-dynamic";

type PageProps = { searchParams: Promise<{ fixture?: string }> };
const sections = [
  ["overview", "Visão geral"], ["screens", "Telas e permanência"],
  ["features", "Funcionalidades"], ["journeys", "Jornadas"],
  ["expected", "Esperado × observado"], ["quality", "Qualidade dos dados"],
] as const;

function Empty({ description }: { description: string }) {
  return <div className="analytics-empty"><strong>Não medido</strong><p>{description}</p></div>;
}

function Metric({ label, value, note }: { label: string; value: string; note: string }) {
  return <article className="analytics-metric"><span>{label}</span><strong>{value}</strong><small>{note}</small></article>;
}

function DataContext({ n, denominator, quality }: { n: string; denominator: string; quality: string }) {
  return <div className="analytics-context"><span>Definição <b>v1 · proposta</b></span><span>Janela <b>semana local parcial</b></span><span>N <b>{n}</b></span><span>Denominador <b>{denominator}</b></span><span>Qualidade <b>{quality}</b></span></div>;
}

export default async function AnalyticsPage({ searchParams }: PageProps) {
  const development = process.env.NODE_ENV !== "production";
  const allowed = (process.env.TYDE_ANALYTICS_ALLOWED_EMAILS ?? "").split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
  if (!development && !allowed.length) notFound();
  if (!development) {
    const user = await requireChatGPTUser("/analytics");
    if (!allowed.includes(user.email.toLowerCase())) {
      return <main className="analytics-page"><div className="analytics-access"><h1>Sem permissão</h1><p>Seu acesso não está habilitado para o painel interno de analytics.</p><Link href="/">Voltar à Tyde</Link></div></main>;
    }
  }
  const params = await searchParams;
  const showFixture = development && params.fixture === "1";
  const data = showFixture ? aggregateSyntheticEvents(SYNTHETIC_EVENTS) : null;
  const number = (value: number) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(value);

  return <main className="analytics-page">
    <div className="analytics-shell">
      <aside className="analytics-sidebar" aria-label="Navegação do painel">
        <Link href="/" className="analytics-brand">TYDE <span>× Analytics</span></Link>
        <div className="analytics-sidebar-label">Painel interno</div>
        <nav>{sections.map(([id, label], index) => <a key={id} href={`#${id}`}><span>{String(index + 1).padStart(2, "0")}</span>{label}</a>)}</nav>
        <div className="analytics-sidebar-footer"><span className="analytics-status-dot" /> Coleta real desligada</div>
      </aside>

      <div className="analytics-content">
        <header className="analytics-header">
          <div><span className="analytics-eyebrow">Inteligência de produto / contrato v1</span><h1>Uso da plataforma</h1><p>Investigue sinais de uso com definição, N e qualidade. A telemetria não demonstra atenção ou valor institucional por si só.</p></div>
          <Link href="/" className="analytics-back">Voltar ao workspace ↗</Link>
        </header>
        <div className={`analytics-banner ${showFixture ? "synthetic" : ""}`} role="status">
          <strong>{showFixture ? "Teste sintético" : "Sem dados de uso"}</strong>
          <span>{showFixture ? "Eventos artificiais de QA. Nenhuma pessoa ou conta real foi observada." : "Nenhum evento de produto é coletado. Identidade, finalidade, retenção, acesso e fonte de dados aguardam decisão da equipe."}</span>
          {development && <Link href={showFixture ? "/analytics" : "/analytics?fixture=1"}>{showFixture ? "Ver estado sem dados" : "Abrir exemplo sintético"}</Link>}
        </div>
        <div className="analytics-filters" aria-label="Contexto dos dados">
          <span>Ambiente <b>{showFixture ? "Sintético" : "Não configurado"}</b></span>
          <span>Semana <b>{showFixture ? "12–18 out 2026 · parcial" : "Não definida"}</b></span>
          <span>Fuso <b>America/Recife</b></span>
          <span>Esquema <b>v1 · proposta</b></span>
        </div>

        <section id="overview" className="analytics-section"><div className="analytics-section-head"><span>01 / Rotina</span><h2>Visão geral</h2><p>Atividade exige uma ação semântica. Exposição passiva e abertura da página não contam como uso ativo.</p></div>
          {data ? <><div className="analytics-metrics"><Metric label="Pessoas ativas" value={data.activeActorCount === null ? "Indisponível" : String(data.activeActorCount)} note="Apenas IDs artificiais; roster elegível ausente" /><Metric label="Contas ativas" value={data.activeAccountCount === null ? "Indisponível" : String(data.activeAccountCount)} note="Associação artificial; sem taxa de adoção" /><Metric label="Sessões qualificadas" value={String(data.qualifiedSessionCount)} note={`N=${data.sessionCount} sessões; janela parcial`} /><Metric label="Exposição visível" value={`${number(data.visibleMinutes)} min`} note="União de intervalos por ator; não é atenção" /></div>
            {data.accountExposure.length ? <div className="analytics-metrics analytics-metrics-secondary"><Metric label="Conta · member-minutes" value={`${number(data.accountExposure[0].memberMinutes)} min`} note="Soma dos membros, abas deduplicadas por pessoa" /><Metric label="Conta · relógio único" value={`${number(data.accountExposure[0].clockMinutes)} min`} note="União dos membros; simultaneidade não multiplica" /></div> : null}
            <DataContext n={`${data.qualifiedSessionCount} sessões qualificadas`} denominator="elegíveis não definidos" quality="amostra sintética, parcial" />
            <p className="analytics-note">Taxas e retorno semanal permanecem indisponíveis sem roster e janela completa. Member-minutes e relógio único acima pertencem apenas à conta artificial do teste.</p></> : <Empty description="Atividade semanal, elegíveis, retorno e exposição aparecerão após instrumentação autorizada e reconciliação da fonte." />}
        </section>

        <section id="screens" className="analytics-section"><div className="analytics-section-head"><span>02 / Exposição</span><h2>Telas e permanência</h2><p>O tempo do workspace e dos overlays é contexto do mesmo intervalo; não some essas linhas.</p></div>
          {data ? <><div className="analytics-table-wrap"><table><thead><tr><th>Superfície</th><th>Minutos visíveis</th><th>Checkpoints</th><th>Leitura</th></tr></thead><tbody>{data.visibleMinutesByScreen.map((row) => <tr key={row.screen}><td>{row.screen}</td><td>{number(row.minutes)}</td><td>{row.checkpoints}</td><td>Exposição observada</td></tr>)}{data.overlayMinutes.map((row) => <tr key={row.overlay}><td>↳ {row.overlay}</td><td>{number(row.minutes)}</td><td>Contexto</td><td>Incluído na tela</td></tr>)}</tbody></table></div><DataContext n={`${data.visibleMinutesByScreen.reduce((sum, row) => sum + row.checkpoints, 0)} checkpoints`} denominator="spans válidos observados" quality={`${data.quality.longCheckpointGaps} lacunas >120 s`} /><p className="analytics-note">Bucket de input desconhecido: {data.quality.unknownInput}. Nenhum destes números classifica alguém como atento ou uma aba como abandonada.</p></> : <Empty description="Spans visíveis e recência de input dependem de checkpoints confiáveis. Fechamentos abruptos permanecem censurados." />}
        </section>

        <section id="features" className="analytics-section"><div className="analytics-section-head"><span>03 / Uso de recursos</span><h2>Funcionalidades</h2><p>Abertura, tentativa e resultado técnico são medidas distintas. Um registro local continua restrito ao navegador.</p></div>
          {data ? <><div className="analytics-table-wrap"><table><thead><tr><th>Recurso</th><th>Aberturas</th><th>Pessoas (N)</th><th>Tentativas</th><th>Êxitos locais</th><th>Falhas</th></tr></thead><tbody>{data.features.map((row) => <tr key={row.feature}><td>{row.feature}</td><td>{row.openings}</td><td>{row.actors ?? "Indisponível"}</td><td>{row.starts}</td><td>{row.successes}</td><td>{row.failures}</td></tr>)}</tbody></table></div><DataContext n={`${data.activeActorCount ?? "desconhecido"} atores artificiais`} denominator="disponibilidade/elegíveis ausentes" quality="somente QA sintético" /></> : <Empty description="Alcance e resultado exigem eventos semânticos, disponibilidade da feature e população elegível conhecida." />}
        </section>

        <section id="journeys" className="analytics-section"><div className="analytics-section-head"><span>04 / Caminhos</span><h2>Jornadas</h2><p>Sequências por sessão seguem inatividade qualificada de 30 minutos. Uma conta com várias pessoas não forma uma jornada individual.</p></div>
          {data ? <><div className="analytics-table-wrap"><table><thead><tr><th>Sequência sintética por sessão</th><th>Sessões</th><th>Fração de sessões válidas</th></tr></thead><tbody>{data.journeys.map((row) => <tr key={row.path}><td className="analytics-path">{row.path}</td><td>{row.sessions}</td><td>{data.qualifiedSessionCount ? `${number(row.sessions / data.qualifiedSessionCount * 100)}%` : "Indisponível"}</td></tr>)}</tbody></table></div><DataContext n={`${data.qualifiedSessionCount} sessões válidas`} denominator="sessões qualificadas da fixture" quality="baixo N; exploratório" />
            <h3 className="analytics-subheading">Funil coletivo por conta · teste sintético</h3><p className="analytics-subcopy">Membros diferentes podem cumprir as etapas. Este funil representa processo de equipe; nenhuma linha acima une suas jornadas pessoais.</p><div className="analytics-table-wrap"><table><thead><tr><th>Fila aberta</th><th>Território selecionado depois</th><th>Ação iniciada depois</th><th>Conclusões com mais de um membro</th></tr></thead><tbody><tr><td>{data.accountFunnel.rankingAccounts}</td><td>{data.accountFunnel.selectionAccounts}</td><td>{data.accountFunnel.actionAccounts}</td><td>{data.accountFunnel.multiMemberCompletions}</td></tr></tbody></table></div><DataContext n={`${data.activeAccountCount ?? "desconhecido"} contas artificiais`} denominator="contas elegíveis não definidas" quality="somente QA sintético" /></> : <Empty description="Sem eventos de navegação autorizados, não há caminhos observados para mostrar." />}
        </section>

        <section id="expected" className="analytics-section"><div className="analytics-section-head"><span>05 / Aprendizado</span><h2>Esperado × observado</h2><p>Hipóteses documentais devem ser confrontadas com padrão, explicações rivais e evidência contextual.</p></div>
          <div className="analytics-hypothesis"><div><small>Expectativa candidata</small><strong>O ranking orienta a investigação territorial.</strong><p>Fonte: Matriz de Uso Esperado e Observado · 06/11/2026</p></div><div><small>Observação</small><strong>{data ? "Somente exemplo sintético" : "Não medida"}</strong><p>{data ? "A sequência artificial ranking → seleção ilustra o método; não é descoberta sobre usuários." : "Registrar N, janela, versão e qualidade antes de interpretar."}</p></div><div><small>Próximo teste</small><strong>Walkthrough de tarefa delimitada</strong><p>Comparar com o processo atual e registrar fonte, limitações, leitura do profissional e explicações alternativas.</p></div></div>
        </section>

        <section id="quality" className="analytics-section"><div className="analytics-section-head"><span>06 / Confiabilidade</span><h2>Qualidade dos dados</h2><p>Zero observado, ausente, parcial e indisponível são estados diferentes.</p></div>
          {data ? <><div className="analytics-metrics"><Metric label="Eventos válidos" value={String(data.eventCount)} note="Ambiente sintético isolado" /><Metric label="Duplicatas" value={String(data.quality.duplicates)} note="Deduplicadas por event_id" /><Metric label="Inválidos" value={String(data.quality.invalid)} note="Schema e campos proibidos" /><Metric label="Resultados órfãos" value={String(data.quality.orphanResults)} note="Sem tentativa pareada" /></div><DataContext n={`${data.eventCount} eventos válidos`} denominator="eventos artificiais entregues" quality="sem cobertura de população real" /><p className="analytics-note">Resultados repetidos: {data.quality.duplicateResults} · inícios sem resultado: {data.quality.unpairedStarts} · checkpoint oculto: {data.quality.hiddenCheckpoints} · visibilidade desconhecida: {data.quality.unknownVisibility} · lacunas &gt;120 s: {data.quality.longCheckpointGaps}. A amostra é parcial; não há cobertura de população real.</p></> : <Empty description="A coleta está desligada. Cobertura, atraso, deduplicação e associação de conta ainda não podem ser avaliados." />}
        </section>
        <footer className="analytics-footer">Contrato candidato v1 · Coleta real desligada · Nenhum dado de saúde, CSV, contato ou texto livre integra este painel.</footer>
      </div>
    </div>
  </main>;
}
