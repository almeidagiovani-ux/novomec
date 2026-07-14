import type {
  AplicacaoFiltros,
  CategoriaFiltro,
  DecisaoCuradoria,
  FiltroItem,
  FiltrosPorCategoria,
} from "../types/vehicle";
import type { RankedCandidate } from "./curation-engine";

const CATEGORIES: Array<{ key: CategoriaFiltro; label: string }> = [
  { key: "ar_cabine", label: "filtro de ar cabine" },
  { key: "ar_motor", label: "filtro de ar motor" },
  { key: "oleo", label: "filtro de oleo" },
  { key: "combustivel", label: "filtro de combustivel" },
  { key: "combustivel2", label: "segundo filtro de combustivel" },
  { key: "transmissao", label: "filtro de transmissao" },
  { key: "cambio_auto", label: "filtro de cambio automatico" },
];

function normalizedCode(item: FiltroItem | null | undefined): string | null {
  const code = item?.codigo?.trim().toUpperCase();
  return code || null;
}

function uniqueSources(contenders: RankedCandidate<AplicacaoFiltros>[]) {
  const sources = new Map<string, DecisaoCuradoria["fontes"][number]>();
  for (const contender of contenders) {
    const source = contender.source;
    sources.set(`${source.nome}:${source.versao ?? ""}`, source);
  }
  return Array.from(sources.values());
}

function vehicleLabel(make: string, model: string): string {
  const normalizedMake = make.trim().toUpperCase();
  const normalizedModel = model.trim().toUpperCase();
  return normalizedModel.startsWith(normalizedMake)
    ? model.trim()
    : `${make} ${model}`.trim();
}

function sharedEngineLabel(engines: string[], identified?: string | null): string | null {
  if (engines.length === 1) return engines[0] ?? null;
  const displacements = new Set(
    engines.map((engine) => engine.replace(",", ".").match(/\b\d\.\d\b/)?.[0]).filter(Boolean),
  );
  const valveCounts = new Set(
    engines.map((engine) => engine.match(/\b(?:8|12|16|20|24|32)V\b/i)?.[0]?.toUpperCase()).filter(Boolean),
  );
  const displacement = Array.from(displacements)[0];
  const valveCount = Array.from(valveCounts)[0];
  const identifiedDisplacement = identified?.replace(",", ".").match(/\b\d\.\d\b/)?.[0];
  if (
    displacements.size === 1 &&
    valveCounts.size === 1 &&
    (!identifiedDisplacement || identifiedDisplacement === displacement)
  ) {
    return `${displacement} ${valveCount}`;
  }
  return identified ?? null;
}

export function buildFilterConsensus(args: {
  contenders: RankedCandidate<AplicacaoFiltros>[];
  marca: string;
  modelo: string;
  ano: number;
  motor?: string | null;
}): { filters: AplicacaoFiltros; decision: DecisaoCuradoria } | null {
  if (args.contenders.length < 2) return null;

  const consensus: FiltrosPorCategoria = {};
  const omitted: string[] = [];
  for (const category of CATEGORIES) {
    const items = args.contenders.map((contender) => contender.value.filtros?.[category.key]);
    const codes = items.map(normalizedCode);
    const distinct = new Set(codes.filter((code): code is string => code !== null));
    const allCandidatesAgree = distinct.size === 1 && codes.every((code) => code !== null);

    if (allCandidatesAgree) {
      const firstItem = items.find((item) => normalizedCode(item) !== null);
      consensus[category.key] = firstItem ? { ...firstItem } : null;
    } else if (distinct.size > 0) {
      omitted.push(category.label);
    }
  }

  if (!Object.values(consensus).some((item) => Boolean(item?.codigo))) return null;

  const engines = Array.from(
    new Set(
      args.contenders
        .map((contender) => contender.engine?.trim())
        .filter((engine): engine is string => Boolean(engine)),
    ),
  );
  const lowestScore = Math.min(...args.contenders.map((contender) => contender.score));
  const consensusEngine = sharedEngineLabel(engines, args.motor);
  const origin = args.contenders.some(
    (contender) => contender.value.origem === "catalogo_local",
  )
    ? "catalogo_local"
    : "base_aprendida";
  const applicationDetails = [
    vehicleLabel(args.marca, args.modelo),
    args.ano > 0 ? `Ano ${args.ano}` : null,
    consensusEngine
      ? `${args.motor ? "Motor identificado" : "Motor de catalogo"}: ${consensusEngine}`
      : null,
    engines.length > 1 ? `Aplicacoes compativeis: ${engines.join(" / ")}` : null,
  ].filter(Boolean);

  const motives =
    consensusEngine && (!args.motor || consensusEngine !== args.motor)
      ? [
          "Motorizacao preenchida pelo consenso das aplicacoes compativeis do catalogo.",
          "Somente filtros com o mesmo codigo em todas as aplicacoes compativeis foram exibidos.",
        ]
      : [
          "A fonte da placa nao distinguiu todas as variacoes de motor do catalogo.",
          "Somente filtros com o mesmo codigo em todas as aplicacoes compativeis foram exibidos.",
        ];

  return {
    filters: {
      fabricante: args.contenders[0]?.value.fabricante ?? args.marca,
      aplicacao: args.modelo,
      versao: null,
      motor: consensusEngine,
      ano_inicio: args.ano > 0 ? String(args.ano) : null,
      ano_fim: args.ano > 0 ? String(args.ano) : null,
      combustivel: null,
      origem: origin,
      nivel_confianca: "media",
      match_score: lowestScore,
      aplicacao_display: applicationDetails.join(" | "),
      similar: false,
      base_aprendida: origin === "base_aprendida",
      filtros: consensus,
    },
    decision: {
      estado: "requer_validacao",
      confianca: "media",
      pontuacao: lowestScore,
      motivos: motives,
      fontes: uniqueSources(args.contenders),
      conflitos: omitted.map(
        (label) => `${label}: as aplicacoes divergem; este item foi omitido.`,
      ),
    },
  };
}
