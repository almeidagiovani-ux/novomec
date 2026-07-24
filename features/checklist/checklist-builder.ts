import type {
  CategoriaFiltro,
  ConsultaVeiculo,
  FiltroItem,
} from "@/features/vehicle-search/types/vehicle";

type ChecklistSeedItem = {
  secao: string;
  chave: string;
  titulo: string;
  orientacao?: string;
  referencia?: string;
  origem: "consulta" | "padrao";
};

const STANDARD_ITEMS: Array<Omit<ChecklistSeedItem, "origem">> = [
  { secao: "Motor e fluidos", chave: "nivel_arrefecimento", titulo: "Líquido de arrefecimento", orientacao: "Verificar nível, aspecto e sinais de vazamento." },
  { secao: "Motor e fluidos", chave: "fluido_freio", titulo: "Fluido de freio", orientacao: "Verificar nível, aspecto e condição aparente." },
  { secao: "Motor e fluidos", chave: "fluido_direcao", titulo: "Direção hidráulica ou elétrica", orientacao: "Verificar fluido quando aplicável, ruídos e assistência." },
  { secao: "Motor e fluidos", chave: "transmissao", titulo: "Transmissão", orientacao: "Verificar vazamentos, engates e condição aparente." },
  { secao: "Motor e fluidos", chave: "vazamentos_motor", titulo: "Vazamentos no conjunto", orientacao: "Inspecionar motor, arrefecimento e transmissão." },
  { secao: "Motor e fluidos", chave: "correias_mangueiras", titulo: "Correias e mangueiras", orientacao: "Verificar trincas, ressecamento, folgas e fixação." },
  { secao: "Freios e suspensão", chave: "pastilhas_lonas", titulo: "Pastilhas e lonas", orientacao: "Avaliar desgaste e diferença entre os lados." },
  { secao: "Freios e suspensão", chave: "discos_tambores", titulo: "Discos e tambores", orientacao: "Verificar desgaste, riscos e empenamento aparente." },
  { secao: "Freios e suspensão", chave: "freio_estacionamento", titulo: "Freio de estacionamento", orientacao: "Testar acionamento, curso e retenção." },
  { secao: "Freios e suspensão", chave: "amortecedores", titulo: "Amortecedores", orientacao: "Verificar vazamento, fixação e resposta." },
  { secao: "Freios e suspensão", chave: "folgas_suspensao", titulo: "Folgas e coifas", orientacao: "Inspecionar pivôs, terminais, buchas e coifas." },
  { secao: "Pneus e rodas", chave: "pneus_estado", titulo: "Pneus", orientacao: "Verificar sulcos, desgaste irregular, cortes e bolhas." },
  { secao: "Pneus e rodas", chave: "calibragem", titulo: "Calibragem", orientacao: "Conferir e ajustar conforme a aplicação do veículo." },
  { secao: "Pneus e rodas", chave: "estepe", titulo: "Estepe e ferramentas", orientacao: "Verificar estado, pressão, macaco e chave de roda." },
  { secao: "Elétrica e visibilidade", chave: "bateria", titulo: "Bateria e terminais", orientacao: "Verificar fixação, oxidação e condição de partida." },
  { secao: "Elétrica e visibilidade", chave: "iluminacao", titulo: "Luzes externas", orientacao: "Testar faróis, lanternas, setas, ré e freio." },
  { secao: "Elétrica e visibilidade", chave: "limpadores", titulo: "Palhetas e lavador", orientacao: "Testar limpeza, borracha, esguichos e reservatório." },
  { secao: "Elétrica e visibilidade", chave: "buzina_painel", titulo: "Buzina e luzes do painel", orientacao: "Testar buzina e registrar alertas acesos." },
  { secao: "Segurança e acabamento", chave: "cintos", titulo: "Cintos de segurança", orientacao: "Testar travas, retorno e estado das cintas." },
  { secao: "Segurança e acabamento", chave: "vidros_espelhos", titulo: "Vidros e espelhos", orientacao: "Verificar trincas, regulagens e comandos." },
  { secao: "Segurança e acabamento", chave: "ar_condicionado", titulo: "Ventilação e ar-condicionado", orientacao: "Testar ventilador, comandos e temperatura." },
  { secao: "Segurança e acabamento", chave: "avarias_visuais", titulo: "Avarias visuais de entrada", orientacao: "Registrar riscos, amassados ou peças soltas já existentes." },
];

const FILTER_LABELS: Array<[CategoriaFiltro, string]> = [
  ["ar_motor", "Filtro de ar do motor"],
  ["ar_cabine", "Filtro de cabine"],
  ["oleo", "Filtro de óleo"],
  ["combustivel", "Filtro de combustível"],
  ["combustivel2", "Segundo filtro de combustível"],
  ["transmissao", "Filtro de transmissão"],
  ["cambio_auto", "Filtro de câmbio automático"],
];

function filterReference(filter: FiltroItem): string {
  const preferred = Object.entries(filter.equivalentes ?? {})
    .filter(([brand]) => /^(VOX|MANN|WEGA)/i.test(brand))
    .flatMap(([brand, codes]) => codes.slice(0, 1).map((code) => `${brand} ${code}`))
    .slice(0, 3);
  return [filter.codigo, ...preferred].filter(Boolean).join(" · ");
}

export function buildChecklistItems(consulta: ConsultaVeiculo): ChecklistSeedItem[] {
  const contextual: ChecklistSeedItem[] = [];
  const oil = consulta.lubrificantes?.oleo;
  if (oil?.viscosity || oil?.capacityL || consulta.filtros?.filtros?.oleo?.codigo) {
    contextual.push({
      secao: "Motor e fluidos",
      chave: "oleo_motor",
      titulo: "Óleo do motor",
      orientacao: "Conferir nível, aspecto, vazamentos e necessidade de troca.",
      referencia: [
        oil?.viscosity,
        oil?.capacityL ? `${oil.capacityL} L` : null,
        oil?.certification,
      ].filter(Boolean).join(" · "),
      origem: "consulta",
    });
  }

  for (const [key, label] of FILTER_LABELS) {
    const filter = consulta.filtros?.filtros?.[key];
    if (!filter?.codigo) continue;
    contextual.push({
      secao: "Filtros",
      chave: `filtro_${key}`,
      titulo: label,
      orientacao: "Inspecionar condição e confirmar a aplicação antes da substituição.",
      referencia: filterReference(filter),
      origem: "consulta",
    });
  }

  return [
    ...contextual,
    ...STANDARD_ITEMS.map((item) => ({ ...item, origem: "padrao" as const })),
  ];
}
