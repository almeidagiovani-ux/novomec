import { readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";

import { z } from "zod";

export const ALLOWED_TECHNICAL_SOURCE_DOMAINS = new Set([
  "chevrolet.com.br",
  "www.chevrolet.com.br",
  "honda.com.br",
  "www.honda.com.br",
  "pecas.vw.com.br",
  "www.pecas.vw.com.br",
]);

export const ALLOWED_TECHNICAL_MIRROR_DOMAINS = new Set(["onlycars.com.br"]);

const evidenceSchema = z.object({
  id: z.string().min(1),
  category: z.literal("oleo_motor"),
  make: z.string().min(1),
  model: z.string().min(1),
  engine: z.string().nullable().optional(),
  yearStart: z.number().int().min(1900).max(2200).nullable().optional(),
  yearEnd: z.number().int().min(1900).max(2200).nullable().optional(),
  referenceViscosity: z.string().nullable().optional(),
  alternativeViscosities: z.array(z.string().min(1)).default([]),
  capacityWithFilterL: z.number().positive().max(30).nullable().optional(),
  capacityWithoutFilterL: z.number().positive().max(30).nullable().optional(),
  certification: z.string().nullable().optional(),
  pageStart: z.number().int().positive().nullable().optional(),
  pageEnd: z.number().int().positive().nullable().optional(),
  summary: z.string().nullable().optional(),
  applicabilityNote: z.string().nullable().optional(),
  status: z.enum(["candidata", "revisada", "aprovada"]),
  reviewedAt: z.string().nullable().optional(),
  reviewedBy: z.string().nullable().optional(),
});

const sourceSchema = z.object({
  id: z.string().min(1),
  manufacturer: z.string().min(1),
  title: z.string().min(1),
  type: z.string().min(1),
  url: z.string().url(),
  domain: z.string().min(1),
  official: z.boolean(),
  versionLabel: z.string().nullable().optional(),
  publishedAt: z.string().nullable().optional(),
  retrievedAt: z.string().min(1),
  localFile: z.string().min(1),
  evidence: z.array(evidenceSchema).min(1),
});

const manifestSchema = z.object({
  version: z.literal(1),
  sources: z.array(sourceSchema).min(1),
});

export type TechnicalEvidenceManifest = z.infer<typeof manifestSchema>;
export type TechnicalEvidenceSource = TechnicalEvidenceManifest["sources"][number];

export function validateTechnicalSource(source: TechnicalEvidenceSource): URL {
  const url = new URL(source.url);
  if (url.protocol !== "https:") {
    throw new Error(`Fonte ${source.id} deve usar HTTPS.`);
  }
  if (url.hostname !== source.domain) {
    throw new Error(`Dominio nao permitido para a fonte ${source.id}: ${url.hostname}`);
  }
  if (source.official && !ALLOWED_TECHNICAL_SOURCE_DOMAINS.has(url.hostname)) {
    throw new Error(`Fonte oficial fora dos dominios permitidos: ${url.hostname}`);
  }
  if (!source.official && !ALLOWED_TECHNICAL_MIRROR_DOMAINS.has(url.hostname)) {
    throw new Error(`Espelho tecnico fora dos dominios permitidos: ${url.hostname}`);
  }
  return url;
}

export function resolveTechnicalDocumentPath(localFile: string): string {
  const documentsRoot = resolve(process.cwd(), "data", "manuals");
  const target = resolve(process.cwd(), localFile);
  if (target !== documentsRoot && !target.startsWith(`${documentsRoot}${sep}`)) {
    throw new Error(`Documento fora do diretorio permitido: ${localFile}`);
  }
  return target;
}

export async function readTechnicalEvidenceManifest(): Promise<TechnicalEvidenceManifest> {
  const raw = await readFile(resolve(process.cwd(), "data", "technical-evidence.json"), "utf8");
  const manifest = manifestSchema.parse(JSON.parse(raw) as unknown);
  for (const source of manifest.sources) validateTechnicalSource(source);
  return manifest;
}
