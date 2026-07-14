import { createHash } from "node:crypto";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

import {
  ALLOWED_TECHNICAL_SOURCE_DOMAINS,
  readTechnicalEvidenceManifest,
  resolveTechnicalDocumentPath,
  validateTechnicalSource,
} from "../lib/technical-evidence-manifest";

const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024;

async function main() {
  const manifest = await readTechnicalEvidenceManifest();

  for (const source of manifest.sources) {
    const url = validateTechnicalSource(source);
    const response = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(30_000),
      headers: { "user-agent": "Novomec technical-source-sync/1.0" },
    });
    if (!response.ok) {
      throw new Error(`Falha ao baixar ${source.id}: HTTP ${response.status}`);
    }
    const finalUrl = new URL(response.url);
    if (
      finalUrl.protocol !== "https:" ||
      !ALLOWED_TECHNICAL_SOURCE_DOMAINS.has(finalUrl.hostname)
    ) {
      throw new Error(`Redirecionamento para dominio nao permitido: ${finalUrl.hostname}`);
    }

    const declaredSize = Number(response.headers.get("content-length") ?? 0);
    if (declaredSize > MAX_DOCUMENT_BYTES) {
      throw new Error(`Documento ${source.id} excede o limite de 50 MB.`);
    }

    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.byteLength > MAX_DOCUMENT_BYTES || bytes.subarray(0, 4).toString() !== "%PDF") {
      throw new Error(`Conteudo invalido para ${source.id}: PDF esperado.`);
    }

    const target = resolveTechnicalDocumentPath(source.localFile);
    const temporary = `${target}.tmp`;
    await mkdir(dirname(target), { recursive: true });
    await writeFile(temporary, bytes);
    await rename(temporary, target);

    const hash = createHash("sha256").update(bytes).digest("hex");
    process.stdout.write(`${source.id}: ${bytes.byteLength} bytes, sha256 ${hash}\n`);
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
