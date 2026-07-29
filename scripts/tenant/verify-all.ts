import { existsSync } from "node:fs";
import { resolve } from "node:path";

import { PrismaClient as TenantPrismaClient } from "@prisma/client";
import { PrismaClient as ControlPrismaClient } from "../../generated/control";

async function main() {
  const control = new ControlPrismaClient();
  const tenants = await control.tenant.findMany({
    where: { provisionedAt: { not: null }, status: { not: "ARCHIVED" } },
  });
  const versions = new Map(
    (await control.tenantSchemaVersion.findMany()).map((item) => [item.tenantId, item]),
  );
  let failures = 0;
  for (const tenant of tenants) {
    const database = resolve(
      process.cwd(),
      "data",
      "tenants",
      tenant.storageKey,
      "tenant.db",
    );
    if (!existsSync(database)) {
      console.error(`${tenant.name}: banco ausente`);
      failures += 1;
      continue;
    }
    const db = new TenantPrismaClient({
      datasourceUrl: `file:${database.replace(/\\/g, "/")}`,
    });
    try {
      const [consultations, checklists, orders] = await Promise.all([
        db.consultas_placa.count(),
        db.checklists.count(),
        db.ordens_servico.count(),
      ]);
      console.log(
        `${tenant.name}: OK | versão ${versions.get(tenant.id)?.version ?? "não registrada"} | ${consultations} consultas, ${checklists} checklists, ${orders} OS`,
      );
    } catch (error) {
      console.error(`${tenant.name}: ${error instanceof Error ? error.message : "falha"}`);
      failures += 1;
    } finally {
      await db.$disconnect();
    }
  }
  await control.$disconnect();
  if (failures) throw new Error(`${failures} banco(s) com falha`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
