import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { controlDb } from "@/lib/control-db";
import { disconnectTenantClient } from "@/lib/tenant-db";
import { audit } from "@/features/audit/audit.service";

const OPERATIONAL_TABLES = [
  "ordem_servico_itens",
  "ordens_servico",
  "checklist_itens",
  "checklists",
  "consultas_placa",
  "consultas_lubrificante_api",
  "veiculos_cache",
];

function root(): string {
  return resolve(process.cwd(), process.env.NOVOMEC_DATA_ROOT?.trim() || "data");
}

export function tenantDirectory(storageKey: string): string {
  if (!/^[0-9a-f-]{36}$/i.test(storageKey)) throw new Error("invalid_tenant_storage_key");
  return resolve(root(), "tenants", storageKey);
}

function applyTenantSchema(databasePath: string): void {
  const prismaCli = resolve(process.cwd(), "node_modules", "prisma", "build", "index.js");
  const result = spawnSync(
    process.execPath,
    [prismaCli, "migrate", "deploy", "--schema", "prisma/schema.prisma"],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        DATABASE_URL: `file:${databasePath.replace(/\\/g, "/")}`,
      },
      encoding: "utf8",
    },
  );
  if (result.status !== 0) {
    throw new Error(`tenant_schema_failed:${(result.stderr || result.stdout).slice(-800)}`);
  }
}

function clearOperationalData(databasePath: string): void {
  const database = new DatabaseSync(databasePath);
  try {
    database.exec("PRAGMA foreign_keys=OFF");
    const existing = new Set(
      (
        database
          .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
          .all() as Array<{ name: string }>
      ).map((row) => row.name),
    );
    for (const table of OPERATIONAL_TABLES) {
      if (existing.has(table)) database.exec(`DELETE FROM "${table}"`);
    }
    database.exec("PRAGMA foreign_keys=ON");
    database.exec("VACUUM");
  } finally {
    database.close();
  }
}

export async function provisionTenant(
  tenantId: string,
  options: { preserveLegacyData?: boolean; actorUserId?: string | null } = {},
): Promise<void> {
  const tenant = await controlDb.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) throw new Error("tenant_not_found");
  if (tenant.provisionedAt && existsSync(resolve(tenantDirectory(tenant.storageKey), "tenant.db"))) {
    return;
  }

  const directory = tenantDirectory(tenant.storageKey);
  const databasePath = resolve(directory, "tenant.db");
  mkdirSync(resolve(directory, "storage"), { recursive: true });

  try {
    const source = options.preserveLegacyData
      ? resolve(process.cwd(), "prisma", "dev.db")
      : resolve(process.cwd(), "prisma", "novomec.seed.db");
    if (!existsSync(source)) throw new Error("tenant_seed_database_missing");
    copyFileSync(source, databasePath);
    applyTenantSchema(databasePath);
    if (!options.preserveLegacyData) clearOperationalData(databasePath);

    const now = new Date();
    await controlDb.$transaction([
      controlDb.tenant.update({
        where: { id: tenant.id },
        data: {
          status: tenant.billingExempt ? "ACTIVE" : "PENDING_PAYMENT",
          provisionedAt: now,
        },
      }),
      controlDb.tenantSchemaVersion.upsert({
        where: { tenantId: tenant.id },
        update: { version: "2026072901", migratedAt: now, lastError: null },
        create: { tenantId: tenant.id, version: "2026072901", migratedAt: now },
      }),
    ]);
    await audit({
      tenantId: tenant.id,
      actorUserId: options.actorUserId,
      action: "TENANT_PROVISIONED",
      entityType: "Tenant",
      entityId: tenant.id,
    });
  } catch (error) {
    await disconnectTenantClient(tenant.id);
    if (existsSync(databasePath)) rmSync(databasePath, { force: true });
    await controlDb.tenant.update({
      where: { id: tenant.id },
      data: { status: "PROVISIONING_FAILED" },
    });
    await audit({
      tenantId: tenant.id,
      actorUserId: options.actorUserId,
      action: "TENANT_PROVISIONING_FAILED",
      entityType: "Tenant",
      entityId: tenant.id,
      metadata: { category: error instanceof Error ? error.message.split(":")[0] : "unknown" },
    });
    throw error;
  }
}
