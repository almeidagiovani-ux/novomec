import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";

import { PrismaClient as ControlPrismaClient } from "../../generated/control";

async function main() {
const control = new ControlPrismaClient();
const tenants = await control.tenant.findMany({
  where: { provisionedAt: { not: null }, status: { not: "ARCHIVED" } },
  select: { id: true, storageKey: true },
});

let failures = 0;
for (const tenant of tenants) {
  const directory = resolve(process.cwd(), "data", "tenants", tenant.storageKey);
  const database = resolve(directory, "tenant.db");
  if (!existsSync(database)) {
    console.error(`${tenant.id}: banco ausente`);
    failures += 1;
    continue;
  }
  const backupDirectory = resolve(directory, "backups");
  mkdirSync(backupDirectory, { recursive: true });
  copyFileSync(database, resolve(backupDirectory, `tenant-${Date.now()}.db`));
  const result = spawnSync(
    process.execPath,
    [
      resolve(process.cwd(), "node_modules", "prisma", "build", "index.js"),
      "migrate",
      "deploy",
      "--schema",
      "prisma/schema.prisma",
    ],
    {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: `file:${database.replace(/\\/g, "/")}` },
      stdio: "inherit",
    },
  );
  if (result.status === 0) {
    await control.tenantSchemaVersion.upsert({
      where: { tenantId: tenant.id },
      update: { version: "2026072901", migratedAt: new Date(), lastError: null },
      create: { tenantId: tenant.id, version: "2026072901" },
    });
  } else {
    failures += 1;
    await control.tenantSchemaVersion.upsert({
      where: { tenantId: tenant.id },
      update: { lastError: "migration_failed" },
      create: { tenantId: tenant.id, version: "unknown", lastError: "migration_failed" },
    });
  }
}

await control.$disconnect();
console.log(`${tenants.length - failures}/${tenants.length} tenants migrados.`);
if (failures) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
