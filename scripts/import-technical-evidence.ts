import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { PrismaClient } from "@prisma/client";
import { config } from "dotenv";

import {
  readTechnicalEvidenceManifest,
  resolveTechnicalDocumentPath,
} from "../lib/technical-evidence-manifest";

config({ path: path.resolve(process.cwd(), ".env") });
config({ path: path.resolve(process.cwd(), ".env.local"), override: true });

const prisma = new PrismaClient();

async function documentHash(localFile: string): Promise<string | null> {
  try {
    const bytes = await readFile(resolveTechnicalDocumentPath(localFile));
    if (bytes.subarray(0, 4).toString() !== "%PDF") {
      throw new Error(`Arquivo local nao e PDF: ${localFile}`);
    }
    return createHash("sha256").update(bytes).digest("hex");
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? error.code : null;
    if (code === "ENOENT") return null;
    throw error;
  }
}

async function main() {
  const manifest = await readTechnicalEvidenceManifest();

  for (const source of manifest.sources) {
    const hash = await documentHash(source.localFile);
    await prisma.fontes_tecnicas.upsert({
      where: { id: source.id },
      create: {
        id: source.id,
        fabricante: source.manufacturer,
        titulo: source.title,
        tipo: source.type,
        url: source.url,
        dominio: source.domain,
        oficial: source.official ? 1 : 0,
        versao: source.versionLabel ?? null,
        publicado_em: source.publishedAt ?? null,
        consultado_em: source.retrievedAt,
        hash_documento: hash,
        arquivo_local: source.localFile,
        ativo: 1,
      },
      update: {
        fabricante: source.manufacturer,
        titulo: source.title,
        tipo: source.type,
        url: source.url,
        dominio: source.domain,
        oficial: source.official ? 1 : 0,
        versao: source.versionLabel ?? null,
        publicado_em: source.publishedAt ?? null,
        consultado_em: source.retrievedAt,
        hash_documento: hash,
        arquivo_local: source.localFile,
        ativo: 1,
      },
    });

    for (const evidence of source.evidence) {
      const data = {
        fonte_id: source.id,
        categoria: evidence.category,
        marca: evidence.make,
        modelo: evidence.model,
        motor: evidence.engine ?? null,
        ano_inicio: evidence.yearStart ?? null,
        ano_fim: evidence.yearEnd ?? null,
        viscosidade_referencia: evidence.referenceViscosity ?? null,
        viscosidades_alternativas: JSON.stringify(evidence.alternativeViscosities),
        capacidade_com_filtro: evidence.capacityWithFilterL ?? null,
        capacidade_sem_filtro: evidence.capacityWithoutFilterL ?? null,
        certificacao: evidence.certification ?? null,
        pagina_inicio: evidence.pageStart ?? null,
        pagina_fim: evidence.pageEnd ?? null,
        resumo: evidence.summary ?? null,
        observacao_aplicabilidade: evidence.applicabilityNote ?? null,
        status: evidence.status,
        revisado_em: evidence.reviewedAt ?? null,
        revisado_por: evidence.reviewedBy ?? null,
      };
      await prisma.evidencias_tecnicas.upsert({
        where: { id: evidence.id },
        create: { id: evidence.id, ...data },
        update: data,
      });
    }

    process.stdout.write(
      `${source.id}: ${source.evidence.length} evidencia(s), documento ${hash ? "verificado" : "nao baixado"}\n`,
    );
  }
}

main()
  .catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
