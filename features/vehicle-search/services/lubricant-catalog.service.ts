import "server-only";

import { createHash } from "node:crypto";
import { createRequire } from "node:module";

import { db } from "@/lib/db";
import { compactCurationText, extractModelTokens, normalizeCurationText } from "./curation-engine";
import type { VehicleType } from "./vehicle-type";

export type CatalogOilRecommendation = {
  id: string;
  make: string;
  model: string;
  engine: string | null;
  yearStart: number | null;
  yearEnd: number | null;
  viscosity: string | null;
  capacityL: number | null;
  capacityContext: string | null;
  certification: string | null;
  product: string | null;
  page: number | null;
  status: string;
  source: {
    id: string;
    name: string;
    title: string;
    authority: string;
    version: string | null;
    retrievedAt: string;
  };
};

type RapidApiResult = {
  provider: string;
  vehicleId: string | number;
  oleo: {
    viscosity?: string | null;
    capacityL?: number | null;
    certification?: string | null;
  };
  correspondencia: {
    modeloNome: string;
    tipoNome: string;
    pontuacao: number;
    exata: boolean;
  };
};

type RapidApiModule = {
  consultarLubrificantes: (
    make: string,
    model: string,
    year: number,
    engine?: string | null,
  ) => Promise<RapidApiResult | null>;
};

const requireLegacy = createRequire(import.meta.url);
const rapidApi = requireLegacy("../../../src/rapidapid.js") as RapidApiModule;

function mapRow(row: Awaited<ReturnType<typeof queryRecommendations>>[number]): CatalogOilRecommendation {
  return {
    id: row.id,
    make: row.marca,
    model: row.modelo,
    engine: row.motor,
    yearStart: row.ano_inicio,
    yearEnd: row.ano_fim,
    viscosity: row.viscosidade,
    capacityL: row.capacidade_litros,
    capacityContext: row.capacidade_contexto,
    certification: row.certificacao,
    product: row.produto,
    page: row.pagina,
    status: row.status,
    source: {
      id: row.fonte.id,
      name: row.fonte.nome,
      title: row.fonte.titulo,
      authority: row.fonte.autoridade,
      version: row.fonte.versao,
      retrievedAt: row.fonte.consultado_em,
    },
  };
}

function queryRecommendations(makeAliases: string[], model: string, vehicleType: VehicleType) {
  const makes = Array.from(new Set(makeAliases.map(normalizeCurationText).filter(Boolean)));
  const modelTokens = extractModelTokens(model, makeAliases).slice(0, 3);
  return db.recomendacoes_lubrificacao.findMany({
    where: {
      status: {
        in: [
          "extraida_estruturada",
          "extraida_estruturada_revisada",
          "extraida_ocr_validada",
          "revisada",
          "corroborada",
          "api_validada",
        ],
      },
      tipo_veiculo: vehicleType,
      fonte: { ativo: 1 },
      ...(makes.length > 0 ? { marca: { in: makes } } : {}),
      ...(modelTokens.length > 0
        ? { OR: modelTokens.map((token) => ({ modelo: { contains: token } })) }
        : {}),
    },
    include: { fonte: true },
    take: 1000,
  });
}

export async function findCatalogOilRecommendations(args: {
  makeAliases: string[];
  model: string;
  vehicleType: VehicleType;
}): Promise<CatalogOilRecommendation[]> {
  return (await queryRecommendations(args.makeAliases, args.model, args.vehicleType)).map(mapRow);
}

function cacheKey(args: { make: string; model: string; year: number; engine?: string | null }) {
  return [args.make, args.model, args.year, args.engine]
    .map((value) => compactCurationText(String(value ?? "")))
    .join(":");
}

function futureIso(days: number) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function parseCached(raw: string | null): RapidApiResult | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as RapidApiResult;
  } catch {
    return null;
  }
}

function fromRapidResult(
  args: { make: string; model: string; year: number; engine?: string | null },
  result: RapidApiResult,
): CatalogOilRecommendation {
  return {
    id: `rapidapi:${cacheKey(args)}`,
    make: normalizeCurationText(args.make),
    model: normalizeCurationText(args.model),
    engine: args.engine ?? null,
    yearStart: args.year || null,
    yearEnd: args.year || null,
    viscosity: result.oleo.viscosity ?? null,
    capacityL:
      typeof result.oleo.capacityL === "number"
        ? Math.round(result.oleo.capacityL * 10) / 10
        : null,
    capacityContext: "nao_informado_pelo_provedor",
    certification: result.oleo.certification ?? null,
    product: null,
    page: null,
    status: "api_validada",
    source: {
      id: "rapidapi-car-lubricant-advisor",
      name: "Car Lubricant Advisor",
      title: "Car Lubricant Advisor API",
      authority: "provedor_comercial",
      version: result.correspondencia.tipoNome,
      retrievedAt: new Date().toISOString(),
    },
  };
}

async function persistRapidResult(
  args: { make: string; model: string; year: number; engine?: string | null },
  result: RapidApiResult,
) {
  const item = fromRapidResult(args, result);
  const key = createHash("sha256")
    .update(`rapidapi|${cacheKey(args)}`)
    .digest("hex");
  const now = new Date().toISOString();

  await db.fontes_lubrificacao.upsert({
    where: { id: item.source.id },
    create: {
      id: item.source.id,
      nome: item.source.name,
      fabricante: "RapidAPI provider",
      titulo: item.source.title,
      tipo: "api_comercial",
      autoridade: "provedor_comercial",
      escopo: "leve",
      origem_url: "https://rapidapi.com/",
      dominio: "rapidapi.com",
      consultado_em: now,
      status_extracao: "credencial_configurada",
      ativo: 1,
    },
    update: { consultado_em: now, status_extracao: "credencial_configurada", ativo: 1 },
  });
  await db.recomendacoes_lubrificacao.upsert({
    where: { chave: key },
    create: {
      id: `oil-${key.slice(0, 24)}`,
      chave: key,
      fonte_id: item.source.id,
      marca: item.make,
      modelo: item.model,
      motor: item.engine,
      ano_inicio: item.yearStart,
      ano_fim: item.yearEnd,
      viscosidade: item.viscosity,
      capacidade_litros: item.capacityL,
      capacidade_contexto: item.capacityContext,
      certificacao: item.certification,
      tipo_veiculo: "leve",
      status: item.status,
      dados_brutos: JSON.stringify(result),
      importado_em: now,
    },
    update: {
      viscosidade: item.viscosity,
      capacidade_litros: item.capacityL,
      certificacao: item.certification,
      dados_brutos: JSON.stringify(result),
      importado_em: now,
      status: item.status,
    },
  });
  return item;
}

export async function findCommercialOilRecommendation(args: {
  make: string;
  model: string;
  year: number;
  engine?: string | null;
}): Promise<CatalogOilRecommendation | null> {
  if (!process.env.X_RAPIDAPI_KEY?.trim() || !args.year) return null;
  const key = cacheKey(args);
  const cached = await db.consultas_lubrificante_api.findUnique({ where: { chave: key } });
  if (cached && cached.expira_em > new Date().toISOString()) {
    const result = cached.status === "encontrada" ? parseCached(cached.resposta_json) : null;
    return result ? fromRapidResult(args, result) : null;
  }

  const now = new Date().toISOString();
  let result: RapidApiResult | null = null;
  let error: string | null = null;
  try {
    result = await rapidApi.consultarLubrificantes(args.make, args.model, args.year, args.engine);
  } catch (caught) {
    error = caught instanceof Error ? caught.message : "provider_error";
  }

  const valid = Boolean(result?.correspondencia.exata && result.correspondencia.pontuacao >= 80);
  await db.consultas_lubrificante_api.upsert({
    where: { chave: key },
    create: {
      chave: key,
      provedor: "Car Lubricant Advisor",
      marca: args.make,
      modelo: args.model,
      ano: args.year,
      motor: args.engine ?? null,
      veiculo_externo_id: valid ? String(result?.vehicleId) : null,
      correspondencia: valid ? JSON.stringify(result?.correspondencia) : null,
      status: error ? "erro" : valid ? "encontrada" : "sem_correspondencia",
      resposta_json: valid ? JSON.stringify(result) : null,
      erro: error,
      consultado_em: now,
      expira_em: futureIso(error ? 1 : valid ? 30 : 7),
    },
    update: {
      veiculo_externo_id: valid ? String(result?.vehicleId) : null,
      correspondencia: valid ? JSON.stringify(result?.correspondencia) : null,
      status: error ? "erro" : valid ? "encontrada" : "sem_correspondencia",
      resposta_json: valid ? JSON.stringify(result) : null,
      erro: error,
      consultado_em: now,
      expira_em: futureIso(error ? 1 : valid ? 30 : 7),
    },
  });

  return valid && result ? persistRapidResult(args, result) : null;
}
