import { readFile } from "node:fs/promises";
import path from "node:path";

import { PrismaClient } from "@prisma/client";
import { config } from "dotenv";

config({ path: path.resolve(process.cwd(), ".env") });
config({ path: path.resolve(process.cwd(), ".env.local"), override: true });

type ImportData = {
  sources: Array<{
    id: string;
    manufacturer: string | null;
    title: string;
    type: string;
    localFile: string;
    documentHash: string;
    totalPages: number;
    nativeTextPages: number;
    ocrPages: number;
    status: string;
    importedAt: string;
    active: number;
  }>;
  pages: Array<{
    id: string;
    sourceId: string;
    page: number;
    text: string | null;
    method: string;
    quality: number | null;
    textHash: string | null;
  }>;
  applications: Array<{
    id: string;
    sourceId: string;
    page: number;
    category: string;
    filterBrand: string;
    filterCode: string;
    vehicleBrand: string | null;
    application: string;
    engine: string | null;
    yearStart: number | null;
    yearEnd: number | null;
    oemCode: string | null;
    method: string;
    confidence: string;
  }>;
  crossReferences: Array<{
    id: string;
    sourceId: string;
    page: number;
    category: string;
    sourceBrand: string;
    sourceCode: string;
    targetBrand: string;
    targetCode: string;
    method: string;
    confidence: string;
  }>;
};

const prisma = new PrismaClient();
const inputPath = path.resolve(process.cwd(), "data/filter-catalog.import.json");

function chunks<T>(items: T[], size = 400): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }
  return result;
}

async function main() {
  const data = JSON.parse(await readFile(inputPath, "utf8")) as ImportData;

  for (const source of data.sources) {
    await prisma.fontes_catalogo_filtros.upsert({
      where: { id: source.id },
      create: {
        id: source.id,
        fabricante: source.manufacturer,
        titulo: source.title,
        tipo: source.type,
        arquivo_local: source.localFile,
        hash_documento: source.documentHash,
        total_paginas: source.totalPages,
        paginas_com_texto: source.nativeTextPages,
        paginas_com_ocr: source.ocrPages,
        status_extracao: source.status,
        importado_em: source.importedAt,
        ativo: source.active,
      },
      update: {
        fabricante: source.manufacturer,
        titulo: source.title,
        tipo: source.type,
        arquivo_local: source.localFile,
        hash_documento: source.documentHash,
        total_paginas: source.totalPages,
        paginas_com_texto: source.nativeTextPages,
        paginas_com_ocr: source.ocrPages,
        status_extracao: source.status,
        importado_em: source.importedAt,
        ativo: source.active,
      },
    });

    await prisma.correspondencias_catalogo_filtros.deleteMany({ where: { fonte_id: source.id } });
    await prisma.aplicacoes_catalogo_filtros.deleteMany({ where: { fonte_id: source.id } });
    await prisma.paginas_catalogo_filtros.deleteMany({ where: { fonte_id: source.id } });

    const sourcePages = data.pages.filter((item) => item.sourceId === source.id);
    for (const batch of chunks(sourcePages)) {
      await prisma.paginas_catalogo_filtros.createMany({
        data: batch.map((item) => ({
          id: item.id,
          fonte_id: item.sourceId,
          pagina: item.page,
          texto: item.text,
          metodo: item.method,
          qualidade: item.quality,
          hash_texto: item.textHash,
        })),
      });
    }

    const sourceApplications = data.applications.filter((item) => item.sourceId === source.id);
    for (const batch of chunks(sourceApplications)) {
      await prisma.aplicacoes_catalogo_filtros.createMany({
        data: batch.map((item) => ({
          id: item.id,
          fonte_id: item.sourceId,
          pagina: item.page,
          categoria: item.category,
          marca_filtro: item.filterBrand,
          codigo_filtro: item.filterCode,
          marca_veiculo: item.vehicleBrand,
          aplicacao: item.application,
          motor: item.engine,
          ano_inicio: item.yearStart,
          ano_fim: item.yearEnd,
          codigo_oem: item.oemCode,
          metodo: item.method,
          confianca: item.confidence,
        })),
      });
    }

    const sourceCrossReferences = data.crossReferences.filter((item) => item.sourceId === source.id);
    for (const batch of chunks(sourceCrossReferences)) {
      await prisma.correspondencias_catalogo_filtros.createMany({
        data: batch.map((item) => ({
          id: item.id,
          fonte_id: item.sourceId,
          pagina: item.page,
          categoria: item.category,
          marca_origem: item.sourceBrand,
          codigo_origem: item.sourceCode,
          marca_destino: item.targetBrand,
          codigo_destino: item.targetCode,
          metodo: item.method,
          confianca: item.confidence,
        })),
      });
    }
  }

  console.log(
    JSON.stringify({
      fontes: data.sources.length,
      paginas: data.pages.length,
      aplicacoes: data.applications.length,
      correspondencias: data.crossReferences.length,
    }),
  );
}

main()
  .finally(() => prisma.$disconnect())
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
