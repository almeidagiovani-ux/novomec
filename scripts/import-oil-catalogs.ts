import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { PrismaClient } from "@prisma/client";
import { config } from "dotenv";
import { z } from "zod";

config({ path: resolve(process.cwd(), ".env") });
config({ path: resolve(process.cwd(), ".env.local"), override: true });

const nullableString = z.string().nullable().optional();

const sourceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  manufacturer: nullableString,
  title: z.string().min(1),
  type: z.string().min(1),
  authority: z.string().min(1),
  scope: nullableString,
  sourceUrl: z.string().url().nullable().optional(),
  domain: nullableString,
  localFile: z.string().min(1),
  documentHash: z.string().regex(/^[a-f0-9]{64}$/),
  version: nullableString,
  publishedAt: nullableString,
  retrievedAt: z.string().min(1),
  pages: z.number().int().positive(),
  extractionStatus: z.string().min(1),
  active: z.boolean(),
});

const recommendationSchema = z.object({
  id: z.string().min(1),
  key: z.string().regex(/^[a-f0-9]{64}$/),
  sourceId: z.string().min(1),
  make: z.string().min(1),
  model: z.string().min(1),
  engine: nullableString,
  yearStart: z.number().int().nullable().optional(),
  yearEnd: z.number().int().nullable().optional(),
  viscosity: nullableString,
  capacityL: z.number().positive().max(60).nullable().optional(),
  capacityContext: nullableString,
  certification: nullableString,
  product: nullableString,
  productCodes: z.array(z.number().int().positive()),
  vehicleType: z.string().min(1),
  page: z.number().int().positive().nullable().optional(),
  status: z.string().min(1),
  raw: z.unknown().optional(),
});

const importSchema = z.object({
  version: z.literal(1),
  generatedAt: z.string().min(1),
  sources: z.array(sourceSchema),
  recommendations: z.array(recommendationSchema),
});

const db = new PrismaClient();

async function main() {
  const importFile = resolve(process.cwd(), "data", "oil-catalog.import.json");
  const payload = importSchema.parse(JSON.parse(await readFile(importFile, "utf8")));
  const sourceIds = payload.sources.map((source) => source.id);
  const existingSources = await db.fontes_lubrificacao.findMany({
    where: { id: { in: sourceIds } },
    select: { id: true, hash_documento: true, status_extracao: true, ativo: true },
  });
  const existingById = new Map(existingSources.map((source) => [source.id, source]));
  const canonicalByHash = new Map<string, string>();
  const duplicateOf = new Map<string, string>();
  for (const source of payload.sources) {
    const canonical = canonicalByHash.get(source.documentHash);
    if (canonical) duplicateOf.set(source.id, canonical);
    else canonicalByHash.set(source.documentHash, source.id);
  }

  const effectiveSources = payload.sources.map((source) => {
    const canonical = duplicateOf.get(source.id);
    return {
      ...source,
      active: canonical ? false : source.active,
      extractionStatus: canonical ? `duplicata_de:${canonical}` : source.extractionStatus,
    };
  });
  const changedSourceIds = new Set(
    effectiveSources
      .filter((source) => {
        const existing = existingById.get(source.id);
        return (
          !existing ||
          existing.hash_documento !== source.documentHash ||
          existing.status_extracao !== source.extractionStatus ||
          existing.ativo !== (source.active ? 1 : 0)
        );
      })
      .map((source) => source.id),
  );

  await db.$transaction(async (transaction) => {
    await transaction.recomendacoes_lubrificacao.deleteMany({
      where: { fonte_id: { in: Array.from(changedSourceIds) } },
    });

    for (const source of effectiveSources) {
      const data = {
        nome: source.name,
        fabricante: source.manufacturer ?? null,
        titulo: source.title,
        tipo: source.type,
        autoridade: source.authority,
        escopo: source.scope ?? null,
        origem_url: source.sourceUrl ?? null,
        dominio: source.domain ?? null,
        arquivo_local: source.localFile,
        hash_documento: source.documentHash,
        versao: source.version ?? null,
        publicado_em: source.publishedAt ?? null,
        consultado_em: source.retrievedAt,
        paginas: source.pages,
        status_extracao: source.extractionStatus,
        ativo: source.active ? 1 : 0,
      };
      await transaction.fontes_lubrificacao.upsert({
        where: { id: source.id },
        create: { id: source.id, ...data },
        update: data,
      });
    }

    await transaction.recomendacoes_lubrificacao.createMany({
      data: payload.recommendations
        .filter((item) => changedSourceIds.has(item.sourceId) && !duplicateOf.has(item.sourceId))
        .map((item) => ({
        id: item.id,
        chave: item.key,
        fonte_id: item.sourceId,
        marca: item.make,
        modelo: item.model,
        motor: item.engine ?? null,
        ano_inicio: item.yearStart ?? null,
        ano_fim: item.yearEnd ?? null,
        viscosidade: item.viscosity ?? null,
        capacidade_litros: item.capacityL ?? null,
        capacidade_contexto: item.capacityContext ?? null,
        certificacao: item.certification ?? null,
        produto: item.product ?? null,
        codigos_produto: JSON.stringify(item.productCodes),
        tipo_veiculo: item.vehicleType,
        pagina: item.page ?? null,
        status: item.status,
        dados_brutos: item.raw === undefined ? null : JSON.stringify(item.raw),
        importado_em: payload.generatedAt,
        })),
    });

    const rapidApiConfigured = Boolean(process.env.X_RAPIDAPI_KEY?.trim());
    await transaction.fontes_lubrificacao.upsert({
      where: { id: "rapidapi-car-lubricant-advisor" },
      create: {
        id: "rapidapi-car-lubricant-advisor",
        nome: "Car Lubricant Advisor",
        fabricante: "RapidAPI provider",
        titulo: "Car Lubricant Advisor API",
        tipo: "api_comercial",
        autoridade: "provedor_comercial",
        escopo: "leve",
        origem_url: "https://rapidapi.com/",
        dominio: "rapidapi.com",
        consultado_em: payload.generatedAt,
        status_extracao: rapidApiConfigured ? "credencial_configurada" : "sem_credencial",
        ativo: rapidApiConfigured ? 1 : 0,
      },
      update: {
        consultado_em: payload.generatedAt,
        status_extracao: rapidApiConfigured ? "credencial_configurada" : "sem_credencial",
        ativo: rapidApiConfigured ? 1 : 0,
      },
    });
  }, { timeout: 60_000 });

  const [sources, recommendations, withViscosity, pendingReview] = await Promise.all([
    db.fontes_lubrificacao.count({ where: { ativo: 1 } }),
    db.recomendacoes_lubrificacao.count(),
    db.recomendacoes_lubrificacao.count({ where: { viscosidade: { not: null } } }),
    db.recomendacoes_lubrificacao.count({ where: { status: "revisao_pendente" } }),
  ]);

  console.log(JSON.stringify({
    sources,
    recommendations,
    withViscosity,
    pendingReview,
    changedSources: changedSourceIds.size,
    skippedSources: payload.sources.length - changedSourceIds.size,
    duplicates: duplicateOf.size,
  }));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
