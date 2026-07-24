import "server-only";

import { createRequire } from "node:module";

import { db } from "@/lib/db";
import { placaSchema } from "../schemas/search-vehicle.schema";
import {
  compactCurationText,
  curateCandidates,
  extractModelTokens,
  normalizeCurationText,
  type CurationCandidate,
  type VehicleFingerprint,
} from "./curation-engine";
import { evaluateEvidenceApplicability } from "./technical-evidence-engine";
import { buildFilterConsensus } from "./filter-consensus";
import { buildLegacyEquivalents } from "./filter-equivalents";
import { mapLegacyFilterColumns } from "./legacy-filter-columns";
import { completeOilFields, isTechnicalCertification } from "./oil-field-composer";
import {
  findCatalogOilRecommendations,
  findCommercialOilRecommendation,
  type CatalogOilRecommendation,
} from "./lubricant-catalog.service";
import {
  inferEngineFromModel,
  preferDetailedEngine,
  sanitizeEngineLabel,
} from "./vehicle-identity";
import {
  classifyVehicleType,
  inferEngineDisplacement,
  type VehicleType,
} from "./vehicle-type";
import {
  bestConsultation,
  consultationQuality,
  CONSULTATION_RESULT_VERSION,
  parseConsultationSnapshot,
} from "./consultation-snapshot";
import type {
  AplicacaoFiltros,
  CategoriaFiltro,
  ConsultaVeiculo,
  DecisaoCuradoria,
  Equivalentes,
  EvidenciaTecnicaOleo,
  FiltroItem,
  FiltrosPorCategoria,
  Lubrificantes,
  ResultadoConsulta,
} from "../types/vehicle";

type AplicacaoRow = {
  CodigoAplicacao: number;
  DescricaoFabricante: string | null;
  DescricaoAplicacao: string | null;
  Versao: string | null;
  Motor: string | null;
  AnoInicial: string | null;
  AnoFinal: string | null;
  Combustivel: string | null;
  FiltroArCabine: string | null;
  FiltroAr1: string | null;
  FiltroLub1: string | null;
  FiltroComb1: string | null;
  FiltroComb2: string | null;
  FiltroTransmissao: string | null;
  FiltroCambioAuto: string | null;
  search_text: string | null;
  ComplementoAplicacao3_1: string | null;
};

type LegacyPlateData = {
  placa?: string | null;
  placa_mercosul?: string | null;
  marca?: string | null;
  modelo?: string | null;
  modelo_original?: string | null;
  motor?: string | null;
  ano?: string | number | null;
  ano_modelo?: number | null;
  ano_fabricacao?: number | null;
  cor?: string | null;
  chassi?: string | null;
  combustivel?: string | null;
  modelo_fipe?: string | null;
  codigo_fipe?: string | null;
  valor_fipe?: string | null;
  mes_referencia?: string | null;
};

type LegacyFipeData = {
  fipe_encontrado?: boolean;
  codigo_fipe?: string | null;
  valor_fipe?: string | null;
  marca_fipe?: string | null;
  nome_fipe?: string | null;
  ano_fipe?: number | null;
  combustivel?: string | null;
  mes_referencia?: string | null;
};

type LegacyApiModule = {
  consultarPlaca: (placa: string) => Promise<LegacyPlateData | null>;
  consultarFipe: (
    marca: string,
    modelo: string,
    ano?: number | null,
    detalhesModelo?: string | null,
    combustivel?: string | null,
  ) => Promise<LegacyFipeData | null>;
};

type VehicleSource = {
  fonte: "api" | "cache";
  placa: string;
  placa_mercosul?: string | null;
  marca: string;
  modelo: string;
  motor?: string | null;
  ano_modelo?: number | null;
  ano_fabricacao?: number | null;
  cor?: string | null;
  chassi?: string | null;
  combustivel?: string | null;
  modelo_fipe?: string | null;
  codigo_fipe?: string | null;
  valor_fipe?: string | null;
  mes_referencia?: string | null;
  raw: unknown;
};

const requireLegacy = createRequire(import.meta.url);
const legacyApi = requireLegacy("../../../src/api.js") as LegacyApiModule;
const inFlightPlateLookups = new Map<string, Promise<LegacyPlateData | null>>();
const PLATE_LOOKUP_TIMEOUT_MS = 25_000;
const FIPE_LOOKUP_TIMEOUT_MS = 15_000;
const FIPE_POSITIVE_CACHE_MS = 30 * 24 * 60 * 60 * 1000;
const FIPE_NEGATIVE_CACHE_MS = 7 * 24 * 60 * 60 * 1000;

function hasUsableIdentity(source: VehicleSource | null): source is VehicleSource {
  return Boolean(
    source?.marca.trim() &&
      source.modelo.trim() &&
      ((source.ano_modelo ?? 0) > 0 || (source.ano_fabricacao ?? 0) > 0),
  );
}

function fetchPlateOnce(placa: string): Promise<LegacyPlateData | null> {
  const current = inFlightPlateLookups.get(placa);
  if (current) return current;

  const lookup = new Promise<LegacyPlateData | null>((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error("plate_lookup_timeout")),
      PLATE_LOOKUP_TIMEOUT_MS,
    );
    legacyApi.consultarPlaca(placa).then(resolve, reject).finally(() => clearTimeout(timeout));
  }).finally(() => {
    inFlightPlateLookups.delete(placa);
  });

  inFlightPlateLookups.set(placa, lookup);
  return lookup;
}

function normalizeText(value: string | null | undefined): string {
  return normalizeCurationText(value);
}

function compactKey(value: string | null | undefined): string {
  return compactCurationText(value);
}

function parseYear(value: unknown): number {
  return Number.parseInt(String(value ?? "").replace(/[^0-9]/g, "").slice(0, 4), 10) || 0;
}

function toNullableString(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  return String(value);
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number.parseInt(String(value), 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseJson(raw: string | null | undefined): unknown {
  if (!raw) return {};
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return {};
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function hasFilterCodes(filters: AplicacaoFiltros | null | undefined): boolean {
  return Object.values(filters?.filtros ?? {}).some((item) => Boolean(item?.codigo));
}

function cacheToVehicleSource(
  cached: Awaited<ReturnType<typeof db.veiculos_cache.findUnique>>,
): VehicleSource | null {
  if (!cached) return null;
  const raw = parseJson(cached.dados_brutos);
  const metadata = asRecord(asRecord(raw)._novomec);
  return {
    fonte: "cache",
    placa: cached.placa,
    placa_mercosul: null,
    marca: cached.marca ?? "",
    modelo: cached.modelo ?? "",
    motor: cached.motor,
    ano_modelo: cached.ano_modelo,
    ano_fabricacao: cached.ano_fabricacao,
    cor: cached.cor,
    chassi: cached.chassi,
    combustivel: toNullableString(asRecord(raw).combustivel),
    modelo_fipe: toNullableString(metadata.fipe_nome),
    codigo_fipe: cached.codigo_fipe,
    valor_fipe: cached.valor_fipe,
    mes_referencia: cached.mes_referencia,
    raw,
  };
}

function apiToVehicleSource(placa: string, data: LegacyPlateData): VehicleSource {
  return {
    fonte: "api",
    placa,
    placa_mercosul: toNullableString(data.placa_mercosul),
    marca: toNullableString(data.marca) ?? "",
    modelo: toNullableString(data.modelo) ?? toNullableString(data.modelo_original) ?? "",
    motor: toNullableString(data.motor),
    ano_modelo: toNullableNumber(data.ano_modelo ?? data.ano),
    ano_fabricacao: toNullableNumber(data.ano_fabricacao),
    cor: toNullableString(data.cor),
    chassi: toNullableString(data.chassi),
    combustivel: toNullableString(data.combustivel),
    modelo_fipe: null,
    codigo_fipe: toNullableString(data.codigo_fipe),
    valor_fipe: toNullableString(data.valor_fipe),
    mes_referencia: toNullableString(data.mes_referencia),
    raw: data,
  };
}

async function enrichVehicleSourceWithFipe(source: VehicleSource): Promise<VehicleSource> {
  const raw = asRecord(source.raw);
  const metadata = asRecord(raw._novomec);
  const lastLookup = Date.parse(String(metadata.fipe_consultado_em ?? ""));
  const hasFipe = Boolean(source.codigo_fipe && source.valor_fipe);
  const cacheTtl = hasFipe ? FIPE_POSITIVE_CACHE_MS : FIPE_NEGATIVE_CACHE_MS;

  if (Number.isFinite(lastLookup) && Date.now() - lastLookup < cacheTtl) return source;

  const modelDetails =
    toNullableString(raw.motor) ??
    toNullableString(raw.modelo_original) ??
    source.motor ??
    null;
  const lookedUpAt = new Date().toISOString();
  let fipe: LegacyFipeData | null = null;

  try {
    fipe = await Promise.race([
      legacyApi.consultarFipe(
        source.marca,
        source.modelo,
        source.ano_modelo ?? source.ano_fabricacao,
        modelDetails,
        source.combustivel,
      ),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), FIPE_LOOKUP_TIMEOUT_MS)),
    ]);
  } catch {
    fipe = null;
  }

  const fipeFound = Boolean(fipe?.fipe_encontrado && fipe.codigo_fipe && fipe.valor_fipe);
  return {
    ...source,
    codigo_fipe: fipeFound ? fipe?.codigo_fipe : source.codigo_fipe,
    valor_fipe: fipeFound ? fipe?.valor_fipe : source.valor_fipe,
    mes_referencia: fipeFound ? fipe?.mes_referencia : source.mes_referencia,
    combustivel: source.combustivel ?? (fipeFound ? fipe?.combustivel : null),
    modelo_fipe: fipeFound ? fipe?.nome_fipe : source.modelo_fipe,
    raw: {
      ...raw,
      _novomec: {
        ...metadata,
        fipe_consultado_em: lookedUpAt,
        fipe_encontrado: fipeFound,
        fipe_nome: fipeFound ? fipe?.nome_fipe : null,
      },
    },
  };
}

async function enrichVehicleSourceWithNationalFleet(
  source: VehicleSource,
): Promise<VehicleSource> {
  const alias = await db.brand_aliases.findUnique({
    where: { alias: normalizeText(source.marca) },
    select: { fabricante: true },
  });
  const catalogMake = alias?.fabricante ?? normalizeText(source.marca);
  const aliasRows = await db.brand_aliases.findMany({
    where: { fabricante: catalogMake },
    select: { alias: true },
  });
  const makes = Array.from(
    new Set([source.marca, catalogMake, ...aliasRows.map((row) => row.alias)]),
  );
  const modelParts = source.modelo
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean);
  const model = modelParts.at(-1) ?? source.modelo;
  const identityKeys = Array.from(
    new Set(makes.map((make) => compactKey(`${make}/${model}`)).filter(Boolean)),
  );
  const years = Array.from(
    new Set(
      [source.ano_fabricacao, source.ano_modelo].filter(
        (year): year is number => typeof year === "number" && year > 0,
      ),
    ),
  );
  const match =
    identityKeys.length > 0 && years.length > 0
      ? await db.frota_nacional_veiculos.findFirst({
          where: {
            marca_modelo_normalizado: { in: identityKeys },
            ano_fabricacao: { in: years },
            fonte: { ativo: 1 },
          },
          select: {
            marca_modelo: true,
            ano_fabricacao: true,
            quantidade: true,
            fonte_id: true,
          },
          orderBy: { quantidade: "desc" },
        })
      : null;
  const raw = asRecord(source.raw);
  const metadata = asRecord(raw._novomec);
  return {
    ...source,
    raw: {
      ...raw,
      _novomec: {
        ...metadata,
        frota_nacional: match
          ? {
              confirmada: true,
              marca_modelo: match.marca_modelo,
              ano_fabricacao: match.ano_fabricacao,
              quantidade: Number(match.quantidade),
              fonte_id: match.fonte_id,
            }
          : { confirmada: false },
      },
    },
  };
}

function learnedFiltersToApplication(args: {
  row: Awaited<ReturnType<typeof db.veiculos_filtros.findFirst>>;
  marca: string;
  modelo: string;
}): AplicacaoFiltros | null {
  const { row, marca, modelo } = args;
  if (!row) return null;

  return {
    fabricante: row.marca,
    aplicacao: row.modelo?.includes("/") ? row.modelo : `${marca} ${modelo}`.trim(),
    versao: row.observacao ?? "",
    motor: row.motor,
    ano_inicio: row.ano_inicio == null ? null : String(row.ano_inicio),
    ano_fim: row.ano_fim == null ? null : String(row.ano_fim),
    combustivel: null,
    origem: "base_aprendida",
    nivel_confianca: "alta",
    match_score: 90,
    aplicacao_display: `${marca} (${row.marca}) ${row.observacao || modelo} | Motor: ${
      row.motor || ""
    } | ${row.ano_inicio || ""}-${row.ano_fim || ""}`,
    base_aprendida: true,
    filtros: {
      ar_cabine: row.codigo_filtro_cabine ? { codigo: row.codigo_filtro_cabine } : null,
      ar_motor: row.codigo_filtro_ar ? { codigo: row.codigo_filtro_ar } : null,
      oleo: row.codigo_filtro_oleo ? { codigo: row.codigo_filtro_oleo } : null,
      combustivel: row.codigo_filtro_combustivel
        ? { codigo: row.codigo_filtro_combustivel }
        : null,
      combustivel2: null,
      transmissao: row.codigo_filtro_oleo_cambio
        ? { codigo: row.codigo_filtro_oleo_cambio }
        : null,
      cambio_auto: null,
    },
  };
}

function applicationToFilters(
  app: AplicacaoRow,
  marcaPlaca: string,
): AplicacaoFiltros {
  const versao = app.Versao || app.ComplementoAplicacao3_1 || "";
  const fabricante = app.DescricaoFabricante ?? "";
  const marcaDisplay =
    normalizeText(marcaPlaca) === normalizeText(fabricante)
      ? marcaPlaca
      : `${marcaPlaca} (${fabricante})`;

  return {
    fabricante: app.DescricaoFabricante,
    aplicacao: app.DescricaoAplicacao,
    versao: app.Versao,
    motor: app.Motor,
    ano_inicio: app.AnoInicial,
    ano_fim: app.AnoFinal,
    combustivel: app.Combustivel,
    origem: "catalogo_local",
    nivel_confianca: "alta",
    match_score: null,
    aplicacao_display: [
      `${marcaDisplay} ${app.DescricaoAplicacao ?? ""} ${versao}`.trim(),
      app.Motor ? `Motor: ${app.Motor}` : null,
      app.AnoInicial || app.AnoFinal
        ? `${app.AnoInicial ?? ""}-${app.AnoFinal ?? ""}`
        : null,
    ]
      .filter(Boolean)
      .join(" | "),
    similar: false,
    base_aprendida: false,
    filtros: mapLegacyFilterColumns(app),
  };
}

async function findFilters(
  marca: string,
  modelo: string,
  ano: number,
  motor: string | null | undefined,
): Promise<{ filters: AplicacaoFiltros | null; decision: DecisaoCuradoria }> {
  const searchMarca = normalizeText(marca);
  const alias = await db.brand_aliases.findUnique({
    where: { alias: searchMarca },
    select: { fabricante: true },
  });
  const catalogMarca = alias?.fabricante ?? searchMarca;
  const aliasRows = await db.brand_aliases.findMany({
    where: { fabricante: catalogMarca },
    select: { alias: true },
  });
  const makeAliases = [searchMarca, catalogMarca, ...aliasRows.map((row) => row.alias)];
  const modelTokens = extractModelTokens(modelo, makeAliases);
  const searchableTokens = modelTokens.slice(0, 3);

  const rows = (await db.aplicacoes.findMany({
    where:
      searchableTokens.length > 0
        ? {
            AND: [
              { OR: searchableTokens.map((token) => ({ search_text: { contains: token } })) },
              {
                OR: [
                  { FiltroArCabine: { not: null } },
                  { FiltroAr1: { not: null } },
                  { FiltroLub1: { not: null } },
                  { FiltroComb1: { not: null } },
                  { FiltroComb2: { not: null } },
                  { FiltroTransmissao: { not: null } },
                  { FiltroCambioAuto: { not: null } },
                ],
              },
            ],
          }
        : undefined,
    select: {
      CodigoAplicacao: true,
      DescricaoFabricante: true,
      DescricaoAplicacao: true,
      Versao: true,
      Motor: true,
      AnoInicial: true,
      AnoFinal: true,
      Combustivel: true,
      FiltroArCabine: true,
      FiltroAr1: true,
      FiltroLub1: true,
      FiltroComb1: true,
      FiltroComb2: true,
      FiltroTransmissao: true,
      FiltroCambioAuto: true,
      search_text: true,
      ComplementoAplicacao3_1: true,
    },
    take: 300,
  })) satisfies AplicacaoRow[];

  const learnedRows = await db.veiculos_filtros.findMany({
    where: {
      marca: catalogMarca,
      AND: [
        { OR: [{ ano_inicio: null }, { ano_inicio: { lte: ano || 9999 } }] },
        { OR: [{ ano_fim: null }, { ano_fim: { gte: ano || 0 } }] },
      ],
    },
    take: 100,
  });

  const candidates: CurationCandidate<AplicacaoFiltros>[] = [];
  for (const row of learnedRows) {
    if (normalizeText(row.fonte) === "CATALOGO") continue;
    const filters = learnedFiltersToApplication({ row, marca, modelo });
    if (!filters || !hasFilterCodes(filters)) continue;
    const verified = /MANUAL|CURAD|FABRICANTE|CATALOGO/.test(normalizeText(row.fonte));
    candidates.push({
      id: `learned:${row.id}`,
      make: row.marca,
      model: row.modelo,
      searchableText: `${row.observacao ?? ""} ${row.motor ?? ""}`,
      yearStart: row.ano_inicio,
      yearEnd: row.ano_fim,
      engine: row.motor,
      authority: verified ? 5 : 1,
      source: {
        nome: row.fonte || "base local aprendida",
        versao: row.atualizado_em,
        revisado_em: row.atualizado_em,
        verificado: verified,
      },
      signature: JSON.stringify(filters.filtros),
      value: filters,
    });
  }

  for (const row of rows) {
    const filters = applicationToFilters(row, marca);
    if (!hasFilterCodes(filters)) continue;
    candidates.push({
      id: `catalog:${row.CodigoAplicacao}`,
      make: row.DescricaoFabricante ?? "",
      model: row.DescricaoAplicacao ?? "",
      searchableText: `${row.Versao ?? ""} ${row.ComplementoAplicacao3_1 ?? ""} ${row.search_text ?? ""}`,
      yearStart: parseYear(row.AnoInicial) || null,
      yearEnd: row.AnoFinal === ">" ? 9999 : parseYear(row.AnoFinal) || null,
      engine: row.Motor,
      authority: 5,
      source: {
        nome: "catalogo local de filtros",
        versao: `aplicacao:${row.CodigoAplicacao}`,
        revisado_em: null,
        verificado: true,
      },
      signature: JSON.stringify(filters.filtros),
      value: filters,
    });
  }

  const fingerprint: VehicleFingerprint = {
    make: marca,
    makeAliases,
    model: modelo,
    year: ano,
    engine: motor,
  };
  const selection = curateCandidates(fingerprint, candidates);
  if (selection.decision.estado === "conflito") {
    const consensus = buildFilterConsensus({
      contenders: selection.contenders,
      marca,
      modelo,
      ano,
      motor: motor ?? null,
    });
    if (consensus) return consensus;
  }
  if (!selection.selected || selection.decision.estado === "requer_validacao") {
    return { filters: null, decision: selection.decision };
  }

  const filters = selection.selected.value;
  filters.match_score = selection.decision.pontuacao;
  filters.nivel_confianca = selection.decision.confianca;
  return { filters, decision: selection.decision };
}

async function enrichFilters(filters: FiltrosPorCategoria | null | undefined): Promise<void> {
  if (!filters) return;
  const items = Object.entries(filters).filter(
    (entry): entry is [CategoriaFiltro, FiltroItem] => Boolean(entry[1]?.codigo),
  );
  for (const [category, item] of items) {
    const product = await db.produtos.findUnique({
      where: { codigo: item.codigo ?? undefined },
      select: { descricao_es: true, descricao_en: true, tipo: true, dimensoes: true },
    });
    if (product) {
      item.nome = product.descricao_es || product.descricao_en;
      item.tipo = product.tipo;
      item.dimensoes = product.dimensoes;
    }

    const catalogRefs = await db.correspondencias_catalogo_filtros.findMany({
      where: {
        categoria: category,
        confianca: "alta",
        OR: [
          { codigo_origem: item.codigo ?? "" },
          { codigo_destino: item.codigo ?? "" },
        ],
        fonte: { ativo: 1 },
      },
      select: {
        pagina: true,
        marca_origem: true,
        codigo_origem: true,
        marca_destino: true,
        codigo_destino: true,
        fonte: { select: { fabricante: true, titulo: true } },
      },
    });

    const catalogEquivalents: Equivalentes = {};
    for (const ref of catalogRefs) {
      const isOrigin = ref.codigo_origem === item.codigo;
      const brand = isOrigin ? ref.marca_destino : ref.marca_origem;
      const code = isOrigin ? ref.codigo_destino : ref.codigo_origem;
      if (!catalogEquivalents[brand]) catalogEquivalents[brand] = [];
      const codes = catalogEquivalents[brand];
      if (codes && codes.length < 3 && !codes.includes(code)) codes.push(code);
    }

    if (Object.keys(catalogEquivalents).length > 0) {
      item.equivalentes = catalogEquivalents;
      item.equivalentes_status = "verificados";
      item.equivalentes_fontes = Array.from(
        new Map(
          catalogRefs.map((ref) => {
            const source = {
              fabricante: ref.fonte.fabricante,
              titulo: ref.fonte.titulo,
              pagina: ref.pagina,
            };
            return [`${source.titulo}:${source.pagina}`, source] as const;
          }),
        ).values(),
      );
      continue;
    }

    const refs = await db.cross_references.findMany({
      where: {
        codigo_original: item.codigo ?? "",
        categoria: category,
      },
      select: { marca: true, codigo_marca: true, categoria: true },
    });
    const equivalentes = buildLegacyEquivalents(category, refs);
    item.equivalentes = Object.keys(equivalentes).length > 0 ? equivalentes : null;
    item.equivalentes_status = item.equivalentes ? "base_local" : null;
    item.equivalentes_fontes = null;
  }
}

async function findOilSpecs(args: {
  marca: string;
  modelo: string;
  ano: number;
  motor: string | null | undefined;
  vehicleType: VehicleType;
}): Promise<{
  lubricants: Lubrificantes | null;
  decision: DecisaoCuradoria;
  evidence: EvidenciaTecnicaOleo[];
}> {
  type OilValue = NonNullable<Lubrificantes["oleo"]>;

  const alias = await db.brand_aliases.findUnique({
    where: { alias: normalizeText(args.marca) },
    select: { fabricante: true },
  });
  const catalogMake = alias?.fabricante ?? normalizeText(args.marca);
  const aliasRows = await db.brand_aliases.findMany({
    where: { fabricante: catalogMake },
    select: { alias: true },
  });
  const makeAliases = [args.marca, catalogMake, ...aliasRows.map((row) => row.alias)];

  const [curatedRows, catalogRows] = await Promise.all([
    args.vehicleType === "leve" ? db.oleo_specs.findMany({ take: 500 }) : Promise.resolve([]),
    findCatalogOilRecommendations({
      makeAliases,
      model: args.modelo,
      vehicleType: args.vehicleType,
    }),
  ]);
  const candidates: CurationCandidate<OilValue>[] = [];

  for (const row of curatedRows) {
    const verified = row.verificado === 1;
    const value: OilValue = {
      viscosity: row.viscosidade,
      capacityL:
        row.capacidade_litros == null ? null : Math.round(row.capacidade_litros * 10) / 10,
      certification: row.certificacao,
      verificado: verified,
      viscosidade_verificada: verified && Boolean(row.viscosidade),
      capacidade_verificada: verified && row.capacidade_litros != null,
      fonte: row.fonte || "base local curada",
      motorizacao: row.veiculo_motor,
    };
    candidates.push({
      id: `oil-spec:${row.id}`,
      make: row.veiculo_marca,
      model: row.veiculo_modelo ?? "",
      yearStart: row.veiculo_ano_inicio,
      yearEnd: row.veiculo_ano_fim,
      engine: row.veiculo_motor,
      authority: verified ? 5 : 1,
      source: {
        nome: row.fonte || "base local curada",
        versao: `oleo-spec:${row.id}`,
        revisado_em: null,
        verificado: verified,
      },
      signature: JSON.stringify(value),
      value,
    });
  }

  function addCatalogCandidate(row: CatalogOilRecommendation) {
    const isOem = row.source.authority === "manual_oem";
    const authority = isOem
      ? 5
      : row.source.authority === "fabricante_lubrificante"
        ? 3
        : row.source.authority === "provedor_comercial"
          ? 2
          : 1;
    const value: OilValue = {
      viscosity: row.viscosity,
      capacityL:
        row.capacityL == null ? null : Math.round(row.capacityL * 10) / 10,
      certification: isTechnicalCertification(row.certification) ? row.certification : null,
      verificado: isOem,
      viscosidade_verificada: isOem && Boolean(row.viscosity),
      capacidade_verificada: isOem && row.capacityL != null,
      fonte: `${row.source.title}${row.page ? `, pagina ${row.page}` : ""}`,
      motorizacao: row.engine,
      aviso_capacidade:
        row.capacityContext === "com_filtro"
          ? null
          : "O documento nao informa se o volume inclui a troca do filtro.",
    };
    candidates.push({
      id: `oil-catalog:${row.id}`,
      make: row.make,
      model: row.model,
      searchableText: row.product,
      yearStart: row.yearStart && row.yearStart > 0 ? row.yearStart : null,
      yearEnd: row.yearEnd,
      engine: row.engine,
      authority,
      confirmationEligible: isOem,
      source: {
        nome: row.source.title,
        versao: row.source.version ?? `registro:${row.id}`,
        revisado_em: row.source.retrievedAt,
        verificado: true,
      },
      signature: JSON.stringify(value),
      value,
    });
  }

  for (const row of catalogRows) addCatalogCandidate(row);
  const completionRows = [...catalogRows];

  const curateOilCandidates = () => curateCandidates<OilValue>(
    {
      make: args.marca,
      makeAliases,
      model: args.modelo,
      year: args.ano,
      engine: args.motor,
    },
    candidates,
    {
      compareConflicts: (left, right) => {
        const conflicts: string[] = [];
        if (
          left.viscosity &&
          right.viscosity &&
          compactKey(left.viscosity) !== compactKey(right.viscosity)
        ) {
          conflicts.push(`viscosidade ${left.viscosity} difere de ${right.viscosity}`);
        }
        if (
          typeof left.capacityL === "number" &&
          typeof right.capacityL === "number" &&
          Math.abs(left.capacityL - right.capacityL) > 0.1
        ) {
          conflicts.push(`capacidade ${left.capacityL} L difere de ${right.capacityL} L`);
        }
        if (
          left.certification &&
          right.certification &&
          compactKey(left.certification) !== compactKey(right.certification)
        ) {
          conflicts.push(
            `especificacao ${left.certification} difere de ${right.certification}`,
          );
        }
        return conflicts;
      },
    },
  );
  let selection = curateOilCandidates();

  const evidenceRows = await db.evidencias_tecnicas.findMany({
    where: { categoria: "oleo_motor", status: { in: ["revisada", "aprovada"] } },
    include: { fonte: true },
    take: 500,
  });
  const evidence: Array<{ score: number; item: EvidenciaTecnicaOleo }> = [];
  for (const row of evidenceRows) {
    if (row.fonte.ativo !== 1) continue;
    const applicability = evaluateEvidenceApplicability(
      {
        make: args.marca,
        makeAliases,
        model: args.modelo,
        year: args.ano,
        engine: args.motor,
      },
      {
        make: row.marca,
        model: row.modelo,
        yearStart: row.ano_inicio,
        yearEnd: row.ano_fim,
        engine: row.motor,
        official: row.fonte.oficial === 1,
      },
    );
    if (!applicability) continue;

    if (
      applicability.state === "fonte_oficial_compativel" &&
      row.fonte.oficial === 1 &&
      (row.viscosidade_referencia ||
        row.capacidade_com_filtro != null ||
        row.capacidade_sem_filtro != null)
    ) {
      const capacityL = row.capacidade_com_filtro ?? row.capacidade_sem_filtro;
      const value: OilValue = {
        viscosity: row.viscosidade_referencia,
        capacityL,
        certification: row.certificacao,
        verificado: true,
        viscosidade_verificada: Boolean(row.viscosidade_referencia),
        capacidade_verificada: capacityL != null,
        fonte: `${row.fonte.titulo}${row.pagina_inicio ? `, pagina ${row.pagina_inicio}` : ""}`,
        motorizacao: row.motor,
      };
      candidates.push({
        id: `official-evidence:${row.id}`,
        make: row.marca,
        model: row.modelo,
        yearStart: row.ano_inicio,
        yearEnd: row.ano_fim,
        engine: row.motor,
        authority: 5,
        confirmationEligible: true,
        source: {
          nome: row.fonte.titulo,
          versao: row.fonte.versao,
          revisado_em: row.revisado_em ?? row.fonte.consultado_em,
          verificado: true,
        },
        signature: JSON.stringify(value),
        value,
      });
    }

    let alternatives: string[] = [];
    try {
      const parsed = JSON.parse(row.viscosidades_alternativas ?? "[]") as unknown;
      if (Array.isArray(parsed)) {
        alternatives = parsed.filter((item): item is string => typeof item === "string");
      }
    } catch {
      alternatives = [];
    }

    evidence.push({
      score: applicability.score,
      item: {
        id: row.id,
        estado: applicability.state,
        confianca: applicability.confidence,
        viscosidade_referencia: row.viscosidade_referencia,
        viscosidades_alternativas: alternatives,
        capacidade_com_filtro_l: row.capacidade_com_filtro,
        capacidade_sem_filtro_l: row.capacidade_sem_filtro,
        certificacao: row.certificacao,
        resumo: row.resumo,
        aplicabilidade: applicability.explanation,
        observacao_aplicabilidade: row.observacao_aplicabilidade,
        fonte: {
          id: row.fonte.id,
          fabricante: row.fonte.fabricante,
          titulo: row.fonte.titulo,
          url: row.fonte.url,
          versao: row.fonte.versao,
          pagina_inicio: row.pagina_inicio,
          pagina_fim: row.pagina_fim,
          oficial: row.fonte.oficial === 1,
          consultado_em: row.fonte.consultado_em,
          hash_documento: row.fonte.hash_documento,
        },
      },
    });
  }
  evidence.sort((left, right) => right.score - left.score);
  evidence.splice(3);

  selection = curateOilCandidates();
  if (!selection.selected) {
    const commercial =
      args.vehicleType === "leve"
        ? await findCommercialOilRecommendation({
            make: args.marca,
            model: args.modelo,
            year: args.ano,
            engine: args.motor,
          })
        : null;
    if (commercial) {
      addCatalogCandidate(commercial);
      completionRows.push(commercial);
      selection = curateOilCandidates();
    }
  }

  if (selection.selected) {
    const original = selection.selected.value;
    const completion = completeOilFields({
      make: args.marca,
      makeAliases,
      model: args.modelo,
      year: args.ano,
      engine: args.motor,
      base: {
        viscosity: original.viscosity ?? null,
        capacityL: original.capacityL ?? null,
        certification: isTechnicalCertification(original.certification)
          ? original.certification ?? null
          : null,
      },
      candidates: completionRows.map((row) => ({
        id: row.id,
        make: row.make,
        model: row.model,
        engine: row.engine,
        yearStart: row.yearStart,
        yearEnd: row.yearEnd,
        viscosity: row.viscosity,
        capacityL: row.capacityL,
        certification: isTechnicalCertification(row.certification)
          ? row.certification
          : null,
        authority: row.source.authority,
        sourceTitle: row.source.title,
      })),
    });

    if (completion.supplemented.length > 0) {
      const supplemented = new Set(completion.supplemented);
      selection.selected.value = {
        ...original,
        ...completion.value,
        verificado: false,
        viscosidade_verificada:
          Boolean(original.viscosidade_verificada) && !supplemented.has("viscosity"),
        capacidade_verificada:
          Boolean(original.capacidade_verificada) && !supplemented.has("capacityL"),
        fonte: Array.from(new Set([original.fonte, ...completion.sources].filter(Boolean))).join(
          " + ",
        ),
        aviso:
          "Referencia tecnica consolidada para a mesma familia de motor. Confira a aplicacao no manual do veiculo antes da troca.",
      };
      selection.decision = {
        ...selection.decision,
        estado: "recomendado",
        confianca: "media",
        motivos: Array.from(
          new Set([
            ...selection.decision.motivos,
            "campos complementados por fontes tecnicas compativeis",
          ]),
        ),
      };
    } else if (
      completion.value.viscosity == null ||
      completion.value.capacityL == null ||
      completion.value.certification == null
    ) {
      selection.selected.value = {
        ...original,
        ...completion.value,
        aviso:
          "A fonte nao informa todos os campos. Confira a especificacao ausente no manual do veiculo.",
      };
    }
  }

  const topEvidence = evidence[0];
  const topSignatures = new Set(
    evidence
      .filter((entry) => entry.score === topEvidence?.score)
      .map((entry) =>
        JSON.stringify({
          viscosity: entry.item.viscosidade_referencia,
          capacity: entry.item.capacidade_com_filtro_l,
          certification: entry.item.certificacao,
        }),
      ),
  );
  const evidenceConflict = topSignatures.size > 1;
  const evidenceItems = evidence.map((entry) => entry.item);

  if (!selection.selected || selection.decision.estado === "requer_validacao") {
    if (topEvidence) {
      if (!evidenceConflict) {
        const reference = topEvidence.item;
        const completion = completeOilFields({
          make: args.marca,
          makeAliases,
          model: args.modelo,
          year: args.ano,
          engine: args.motor,
          base: {
            viscosity: reference.viscosidade_referencia ?? null,
            capacityL:
              reference.capacidade_com_filtro_l ?? reference.capacidade_sem_filtro_l ?? null,
            certification: isTechnicalCertification(reference.certificacao)
              ? reference.certificacao ?? null
              : null,
          },
          candidates: completionRows.map((row) => ({
            id: row.id,
            make: row.make,
            model: row.model,
            engine: row.engine,
            yearStart: row.yearStart,
            yearEnd: row.yearEnd,
            viscosity: row.viscosity,
            capacityL: row.capacityL,
            certification: isTechnicalCertification(row.certification)
              ? row.certification
              : null,
            authority: row.source.authority,
            sourceTitle: row.source.title,
          })),
        });
        const hasTechnicalValue =
          completion.value.viscosity != null ||
          completion.value.capacityL != null ||
          completion.value.certification != null;
        if (hasTechnicalValue) {
          const referenceDecision: DecisaoCuradoria = {
            estado: "recomendado",
            confianca: reference.confianca,
            pontuacao: topEvidence.score,
            motivos: [
              "referencia tecnica compativel exibida com orientacao de conferencia",
            ],
            fontes: evidenceItems.map((item) => ({
              nome: item.fonte.titulo,
              versao: item.fonte.versao,
              revisado_em: item.fonte.consultado_em,
              verificado: false,
            })),
            conflitos: [],
          };
          return {
            lubricants: {
              oleo: {
                ...completion.value,
                verificado: false,
                viscosidade_verificada: false,
                capacidade_verificada: false,
                fonte: Array.from(
                  new Set(
                    [reference.fonte.titulo, ...completion.sources].filter(Boolean),
                  ),
                ).join(" + "),
                motorizacao: args.motor ?? null,
                aviso:
                  "Referencia tecnica compativel. Confira a aplicacao no manual do ano do veiculo antes da troca.",
              },
            },
            decision: referenceDecision,
            evidence: evidenceItems,
          };
        }
      }
      const decision: DecisaoCuradoria = evidenceConflict
        ? {
            estado: "conflito",
            confianca: "baixa",
            pontuacao: topEvidence.score,
            motivos: ["Ha evidencias documentais divergentes aguardando revisao."],
            fontes: evidenceItems.map((item) => ({
              nome: item.fonte.titulo,
              versao: item.fonte.versao,
              revisado_em: item.fonte.consultado_em,
              verificado: false,
            })),
            conflitos: ["Viscosidade, capacidade ou certificacao divergem entre fontes equivalentes."],
          }
        : {
            estado: "requer_validacao",
            confianca: topEvidence.item.confianca,
            pontuacao: topEvidence.score,
            motivos: [
              topEvidence.item.estado === "fonte_oficial_proxima"
                ? "Existe manual oficial de ano proximo, mas a aplicabilidade ao veiculo ainda precisa ser confirmada."
                : topEvidence.item.fonte.oficial
                  ? "Existe evidencia oficial compativel aguardando promocao para a base de recomendacoes."
                  : "Existe referencia tecnica compativel em acervo independente aguardando confirmacao.",
            ],
            fontes: evidenceItems.map((item) => ({
              nome: item.fonte.titulo,
              versao: item.fonte.versao,
              revisado_em: item.fonte.consultado_em,
              verificado: false,
            })),
            conflitos: [],
          };
      return { lubricants: null, decision, evidence: evidenceItems };
    }
    return { lubricants: null, decision: selection.decision, evidence: [] };
  }

  return {
    lubricants: { oleo: selection.selected.value },
    decision: selection.decision,
    evidence: evidenceItems,
  };
}

async function registerTechnicalResearch(args: {
  marca: string;
  modelo: string;
  ano: number;
  motor: string | null;
  evidenceFound: boolean;
}) {
  const now = new Date().toISOString();
  const key = ["oleo_motor", args.marca, args.modelo, args.ano || "sem-ano", args.motor || "sem-motor"]
    .map((value) => compactKey(String(value)))
    .join(":");
  await db.pesquisas_tecnicas.upsert({
    where: { chave: key },
    create: {
      chave: key,
      categoria: "oleo_motor",
      marca: args.marca,
      modelo: args.modelo,
      ano: args.ano || null,
      motor: args.motor,
      status: args.evidenceFound ? "evidencia_encontrada" : "pendente",
      motivo: args.evidenceFound
        ? "Evidencia documental localizada; falta validar aplicabilidade ou promover a recomendacao."
        : "Nao ha recomendacao aprovada nem evidencia documental compativel.",
      solicitado_em: now,
      atualizado_em: now,
    },
    update: {
      status: args.evidenceFound ? "evidencia_encontrada" : "pendente",
      motivo: args.evidenceFound
        ? "Evidencia documental localizada; falta validar aplicabilidade ou promover a recomendacao."
        : "Nao ha recomendacao aprovada nem evidencia documental compativel.",
      tentativas: { increment: 1 },
      atualizado_em: now,
    },
  });
}

async function buildConsultaFromSource(source: VehicleSource): Promise<ConsultaVeiculo> {
  source = await enrichVehicleSourceWithFipe(source);
  source = await enrichVehicleSourceWithNationalFleet(source);
  const ano = source.ano_modelo ?? source.ano_fabricacao ?? 0;
  const providerMotor = sanitizeEngineLabel(source.motor, source.marca, source.modelo);
  const modelMotor = inferEngineFromModel(source.modelo);
  const sourceMotor = providerMotor ?? modelMotor;
  const filterLookup = await findFilters(
    source.marca,
    source.modelo,
    ano,
    sourceMotor,
  );
  const filtros = filterLookup.filters;
  if (filtros?.filtros) await enrichFilters(filtros.filtros);

  const filterCodes = Object.values(filtros?.filtros ?? {}).map((item) => item?.codigo);
  const vehicleType = classifyVehicleType({ raw: source.raw, filterCodes });
  const inferredDisplacement = inferEngineDisplacement(source.raw, vehicleType);
  const filterMotor = sanitizeEngineLabel(filtros?.motor, source.marca, source.modelo);
  const identifiedMotor = preferDetailedEngine(providerMotor ?? modelMotor, filterMotor);
  const lookupMotor = identifiedMotor ?? inferredDisplacement;

  const oilLookup = await findOilSpecs({
    marca: source.marca,
    modelo: source.modelo,
    ano,
    motor: lookupMotor,
    vehicleType,
  });
  const lubrificantes = oilLookup.lubricants;
  const motor =
    identifiedMotor ??
    sanitizeEngineLabel(lubrificantes?.oleo?.motorizacao, source.marca, source.modelo) ??
    inferredDisplacement;

  if (!lubrificantes?.oleo) {
    await registerTechnicalResearch({
      marca: source.marca,
      modelo: source.modelo,
      ano,
      motor,
      evidenceFound: oilLookup.evidence.length > 0,
    });
  }

  const filtroEncontrado = hasFilterCodes(filtros);
  const result: ConsultaVeiculo = {
    fonte: source.fonte,
    placa: source.placa,
    placa_mercosul: source.placa_mercosul,
    marca: source.marca,
    modelo: source.modelo || filtros?.aplicacao || "",
    motor,
    ano_modelo: source.ano_modelo ?? null,
    ano_fabricacao: source.ano_fabricacao ?? null,
    cor: source.cor ?? null,
    chassi: source.chassi ?? null,
    combustivel: source.combustivel ?? null,
    modelo_fipe: source.modelo_fipe ?? null,
    codigo_fipe: source.codigo_fipe ?? null,
    valor_fipe: source.valor_fipe ?? null,
    mes_referencia: source.mes_referencia ?? null,
    filtro_encontrado: filtroEncontrado,
    filtros,
    lubrificantes,
    evidencias_tecnicas: oilLookup.evidence.length > 0 ? { oleo: oilLookup.evidence } : null,
    ia: null,
    curadoria: {
      motor: "deterministico-v1",
      filtros: filterLookup.decision,
      oleo: oilLookup.decision,
    },
    proveniencia: {
      veiculo: Boolean(
        asRecord(asRecord(asRecord(source.raw)._novomec).frota_nacional).confirmada,
      )
        ? source.fonte === "cache"
          ? "cache_local+frota_nacional"
          : "api_placa+frota_nacional"
        : source.fonte === "cache"
          ? "cache_local"
          : "api_placa",
      filtros: filtros
        ? {
            origem: filtros.origem ?? (filtros.base_aprendida ? "base_aprendida" : "catalogo_local"),
            nivel_confianca: filterLookup.decision.confianca,
            match_score: filterLookup.decision.pontuacao ?? null,
            verificado:
              filterLookup.decision.estado === "confirmado" ||
              filterLookup.decision.estado === "recomendado",
          }
        : null,
      oleo: lubrificantes?.oleo
        ? {
            verificado: lubrificantes.oleo.verificado,
            fonte: lubrificantes.oleo.fonte,
          }
        : { verificado: false, fonte: null },
      ia: null,
    },
  };

  const previousCache = await db.veiculos_cache.findUnique({ where: { placa: source.placa } });
  const persistedResult = bestConsultation(
    parseConsultationSnapshot(previousCache?.resultado_json),
    result,
  );
  persistedResult.fonte = source.fonte;
  const persistedJson = JSON.stringify(persistedResult);
  const now = new Date().toISOString();

  await db.veiculos_cache.upsert({
    where: { placa: source.placa },
    create: {
      placa: source.placa,
      marca: result.marca,
      modelo: result.modelo,
      ano_modelo: toNullableNumber(result.ano_modelo),
      ano_fabricacao: toNullableNumber(result.ano_fabricacao),
      cor: result.cor,
      chassi: result.chassi,
      codigo_fipe: source.codigo_fipe,
      valor_fipe: source.valor_fipe,
      mes_referencia: source.mes_referencia,
      filtro_encontrado: filtroEncontrado ? 1 : 0,
      codigo_filtro_oleo: filtros?.filtros?.oleo?.codigo ?? null,
      codigo_filtro_ar: filtros?.filtros?.ar_motor?.codigo ?? null,
      codigo_filtro_combustivel: filtros?.filtros?.combustivel?.codigo ?? null,
      codigo_filtro_cabine: filtros?.filtros?.ar_cabine?.codigo ?? null,
      dados_brutos: JSON.stringify(source.raw),
      dados_ia: JSON.stringify({ filtros, lubrificantes, evidencias_tecnicas: result.evidencias_tecnicas, curadoria: result.curadoria }),
      motor: result.motor,
      resultado_json: persistedJson,
      resultado_qualidade: consultationQuality(persistedResult),
      resultado_versao: CONSULTATION_RESULT_VERSION,
      ultimo_acesso_em: now,
      total_consultas: 1,
      consultado_em: now,
      atualizado_em: now,
    },
    update: {
      marca: result.marca,
      modelo: result.modelo,
      ano_modelo: toNullableNumber(result.ano_modelo),
      ano_fabricacao: toNullableNumber(result.ano_fabricacao),
      cor: result.cor,
      chassi: result.chassi,
      codigo_fipe: source.codigo_fipe,
      valor_fipe: source.valor_fipe,
      mes_referencia: source.mes_referencia,
      filtro_encontrado: filtroEncontrado ? 1 : 0,
      codigo_filtro_oleo: filtros?.filtros?.oleo?.codigo ?? null,
      codigo_filtro_ar: filtros?.filtros?.ar_motor?.codigo ?? null,
      codigo_filtro_combustivel: filtros?.filtros?.combustivel?.codigo ?? null,
      codigo_filtro_cabine: filtros?.filtros?.ar_cabine?.codigo ?? null,
      dados_brutos: JSON.stringify(source.raw),
      dados_ia: JSON.stringify({ filtros, lubrificantes, evidencias_tecnicas: result.evidencias_tecnicas, curadoria: result.curadoria }),
      motor: result.motor,
      resultado_json: persistedJson,
      resultado_qualidade: consultationQuality(persistedResult),
      resultado_versao: CONSULTATION_RESULT_VERSION,
      ultimo_acesso_em: now,
      total_consultas: { increment: 1 },
      atualizado_em: now,
    },
  });

  return persistedResult;
}

async function recordConsultation(
  input: string,
  usuario: string | null,
  result: ResultadoConsulta,
): Promise<void> {
  const placa = input.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  await db.consultas_placa.create({
    data: result.ok
      ? {
          placa,
          usuario,
          status: "sucesso",
          fonte: result.data.fonte,
          resultado_json: JSON.stringify(result.data),
        }
      : {
          placa,
          usuario,
          status: result.codigo,
          erro: result.erro,
        },
  });
}

export async function consultarVeiculoPorPlaca(
  input: string,
  usuario: string | null = null,
): Promise<ResultadoConsulta> {
  const placaResult = placaSchema.safeParse(input);
  if (!placaResult.success) {
    const result: ResultadoConsulta = {
      ok: false,
      codigo: "invalida",
      erro: "Placa invalida. Use ABC1234 (antiga) ou ABC1D23 (Mercosul).",
    };
    await recordConsultation(input, usuario, result);
    return result;
  }

  const placa = placaResult.data;
  const cached = await db.veiculos_cache.findUnique({ where: { placa } });
  const cachedSource = cacheToVehicleSource(cached);
  if (hasUsableIdentity(cachedSource)) {
    const snapshot = parseConsultationSnapshot(cached?.resultado_json);
    if (snapshot) {
      snapshot.fonte = "cache";
      const now = new Date().toISOString();
      await db.veiculos_cache.update({
        where: { placa },
        data: {
          ultimo_acesso_em: now,
          atualizado_em: now,
          total_consultas: { increment: 1 },
        },
      });
      const result: ResultadoConsulta = { ok: true, data: snapshot };
      await recordConsultation(placa, usuario, result);
      return result;
    }
    await db.veiculos_cache.update({
      where: { placa },
      data: { atualizado_em: new Date().toISOString() },
    });
    const result: ResultadoConsulta = { ok: true, data: await buildConsultaFromSource(cachedSource) };
    await recordConsultation(placa, usuario, result);
    return result;
  }

  let plateData: LegacyPlateData | null = null;
  try {
    plateData = await fetchPlateOnce(placa);
  } catch {
    const result: ResultadoConsulta = {
      ok: false,
      codigo: "fonte_indisponivel",
      erro: "Servico de consulta da placa indisponivel. Tente novamente.",
    };
    await recordConsultation(placa, usuario, result);
    return result;
  }

  if (!plateData) {
    const result: ResultadoConsulta = {
      ok: false,
      codigo: "nao_encontrada",
      erro: "Placa nao encontrada.",
    };
    await recordConsultation(placa, usuario, result);
    return result;
  }

  const apiSource = apiToVehicleSource(placa, plateData);
  const result: ResultadoConsulta = { ok: true, data: await buildConsultaFromSource(apiSource) };
  await recordConsultation(placa, usuario, result);
  return result;
}
