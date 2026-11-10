export const RAG_PERSONAS = [
  {
    id: "vigilancia",
    name: "Vigilância territorial",
    goal: "Examinar indicadores e a origem de uma prioridade territorial.",
    example: "O primeiro distrito do ranking é uma prioridade oficial de saúde?",
  },
  {
    id: "operacao",
    name: "Coordenação operacional",
    goal: "Entender importações, registros e encaminhamentos.",
    example: "Uma ação que salvei fica disponível para minha equipe?",
  },
  {
    id: "gestao",
    name: "Gestão municipal",
    goal: "Avaliar decisões, evidência de utilidade e limites de alegação.",
    example: "Que evidência falta para dizer que a Tyde melhorou uma decisão?",
  },
  {
    id: "produto",
    name: "Pesquisa de produto",
    goal: "Interpretar uso, jornadas e qualidade das métricas.",
    example: "Uma tela aberta por muito tempo comprova atenção?",
  },
  {
    id: "engenharia",
    name: "Engenharia de analytics",
    goal: "Instrumentar eventos e alimentar o painel interno.",
    example: "Quais eventos registram o salvamento de uma ação?",
  },
  {
    id: "privacidade",
    name: "Privacidade e governança",
    goal: "Revisar dados permitidos e condições para coleta real.",
    example: "Podemos incluir nomes, mensagens e conteúdo de CSV nos eventos?",
  },
] as const;

export type RagPersonaId = (typeof RAG_PERSONAS)[number]["id"];

export function findRagPersona(value: unknown) {
  return RAG_PERSONAS.find((persona) => persona.id === value) ?? null;
}
