export type ProfileFunctionCategory = "atendimento" | "bar" | "cozinha" | "operacao" | "eventos";
export type ProfileFunctionIcon = "dining" | "bar" | "kitchen" | "operations" | "events";

export const profileFunctionCategories: { key: ProfileFunctionCategory; title: string; icon: ProfileFunctionIcon }[] = [
  { key: "atendimento", title: "Salão e atendimento", icon: "dining" },
  { key: "bar", title: "Bar e bebidas", icon: "bar" },
  { key: "cozinha", title: "Cozinha e produção", icon: "kitchen" },
  { key: "operacao", title: "Operação e apoio", icon: "operations" },
  { key: "eventos", title: "Eventos", icon: "events" },
];

export const profileFunctions: { slug: string; name: string; sortOrder: number; category: ProfileFunctionCategory }[] = [
  { slug: "garcom", name: "Garçom", sortOrder: 10, category: "atendimento" },
  { slug: "cumim", name: "Cumim", sortOrder: 20, category: "atendimento" },
  { slug: "atendente", name: "Atendente", sortOrder: 30, category: "atendimento" },
  { slug: "atendente-de-lanchonete", name: "Atendente de lanchonete", sortOrder: 40, category: "atendimento" },
  { slug: "caixa", name: "Operador de caixa", sortOrder: 50, category: "atendimento" },
  { slug: "recepcionista-de-salao", name: "Recepcionista / hostess", sortOrder: 60, category: "atendimento" },
  { slug: "maitre", name: "Maître", sortOrder: 70, category: "atendimento" },
  { slug: "sommelier", name: "Sommelier", sortOrder: 80, category: "atendimento" },
  { slug: "barman", name: "Barman", sortOrder: 90, category: "bar" },
  { slug: "barista", name: "Barista", sortOrder: 100, category: "bar" },
  { slug: "atendente-de-bar", name: "Atendente de bar", sortOrder: 110, category: "bar" },
  { slug: "auxiliar-de-barman", name: "Auxiliar de barman", sortOrder: 120, category: "bar" },
  { slug: "copeiro", name: "Copeiro", sortOrder: 130, category: "bar" },
  { slug: "auxiliar-de-cozinha", name: "Auxiliar de cozinha", sortOrder: 140, category: "cozinha" },
  { slug: "cozinheiro", name: "Cozinheiro", sortOrder: 150, category: "cozinha" },
  { slug: "churrasqueiro", name: "Churrasqueiro", sortOrder: 160, category: "cozinha" },
  { slug: "pizzaiolo", name: "Pizzaiolo", sortOrder: 170, category: "cozinha" },
  { slug: "salgadeiro", name: "Salgadeiro", sortOrder: 180, category: "cozinha" },
  { slug: "confeiteiro", name: "Confeiteiro", sortOrder: 190, category: "cozinha" },
  { slug: "padeiro", name: "Padeiro", sortOrder: 200, category: "cozinha" },
  { slug: "saladeiro", name: "Saladeiro", sortOrder: 210, category: "cozinha" },
  { slug: "lavador-de-loucas", name: "Lavador de louças", sortOrder: 220, category: "cozinha" },
  { slug: "seguranca", name: "Segurança", sortOrder: 230, category: "operacao" },
  { slug: "controlador-de-acesso", name: "Controlador de acesso", sortOrder: 240, category: "operacao" },
  { slug: "limpeza", name: "Auxiliar de limpeza", sortOrder: 250, category: "operacao" },
  { slug: "auxiliar-de-servicos-gerais", name: "Auxiliar de serviços gerais", sortOrder: 260, category: "operacao" },
  { slug: "estoquista-repositor", name: "Estoquista / repositor", sortOrder: 270, category: "operacao" },
  { slug: "entregador", name: "Entregador", sortOrder: 280, category: "operacao" },
  { slug: "apoio-de-eventos", name: "Apoio de eventos", sortOrder: 290, category: "eventos" },
  { slug: "recepcionista-de-eventos", name: "Recepcionista de eventos", sortOrder: 300, category: "eventos" },
  { slug: "montador-de-eventos", name: "Montador / desmontador de eventos", sortOrder: 310, category: "eventos" },
  { slug: "promotor-de-eventos", name: "Promotor de eventos", sortOrder: 320, category: "eventos" },
  { slug: "monitor-de-recreacao", name: "Monitor de recreação", sortOrder: 330, category: "eventos" },
];

export const profileFunctionGroups = profileFunctionCategories.map((category) => ({
  ...category,
  functions: profileFunctions.filter((item) => item.category === category.key).slice(0, 5),
}));
