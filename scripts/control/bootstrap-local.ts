import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { config } from "dotenv";

import { PrismaClient } from "../../generated/control";
import {
  provisionTenant,
  tenantDirectory,
} from "../../features/tenants/provisioning.service";

config({ path: resolve(process.cwd(), ".env.local") });
config({ path: resolve(process.cwd(), ".env") });

type LegacyUsers = { version: 1; users: Record<string, string> };

function legacyUsers(): LegacyUsers | null {
  const encoded = process.env.NOVOMEC_AUTH_USERS_B64?.trim();
  if (!encoded) return null;
  try {
    return JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as LegacyUsers;
  } catch {
    return null;
  }
}

async function main() {
  const db = new PrismaClient();
  const slug = "oficina-local";
  const configuredName = process.env.NOVOMEC_LEGACY_TENANT_NAME?.trim() || "Oficina local";
  const ownerUsername = process.env.NOVOMEC_LEGACY_OWNER_USERNAME?.trim().toLowerCase() || "giovani";
  const users = legacyUsers();
  const userMappings: Array<{ username: string; userId: string }> = [];
  const tenantIdsToProvision = new Set<string>();

  if (!existsSync(resolve(process.cwd(), "data", "control", "control.db"))) {
    throw new Error("control_database_missing_run_migrations");
  }

  let tenant = await db.tenant.findUnique({ where: { slug } });
  if (!tenant) {
    tenant = await db.tenant.create({
      data: {
        name: configuredName,
        slug,
        storageKey: randomUUID(),
        status: "PROVISIONING",
        billingExempt: true,
        billing: { create: { billingStatus: "ACTIVE" } },
      },
    });
  }

  if (users?.version === 1) {
    for (const [username, passwordHash] of Object.entries(users.users)) {
      const normalized = username.trim().toLowerCase();
      if (!/^[a-z0-9._-]{2,40}$/.test(normalized)) continue;
      const user = await db.user.upsert({
        where: { emailNormalized: `${normalized}@legacy.novomec.local` },
        update: {
          username: normalized,
          passwordHash,
          passwordAlgorithm: "scrypt_legacy",
          status: "ACTIVE",
        },
        create: {
          username: normalized,
          email: `${normalized}@legacy.novomec.local`,
          emailNormalized: `${normalized}@legacy.novomec.local`,
          name: normalized.charAt(0).toUpperCase() + normalized.slice(1),
          passwordHash,
          passwordAlgorithm: "scrypt_legacy",
          status: "ACTIVE",
          platformRole: normalized === ownerUsername ? "PLATFORM_ADMIN" : null,
          emailVerifiedAt: new Date(),
        },
      });
      const userTenant =
        normalized === ownerUsername
          ? tenant
          : await db.tenant.upsert({
              where: { slug: `oficina-${normalized}` },
              update: {
                name: `Oficina ${normalized.charAt(0).toUpperCase() + normalized.slice(1)}`,
                billingExempt: true,
              },
              create: {
                name: `Oficina ${normalized.charAt(0).toUpperCase() + normalized.slice(1)}`,
                slug: `oficina-${normalized}`,
                storageKey: randomUUID(),
                status: "PROVISIONING",
                billingExempt: true,
                billing: { create: { billingStatus: "ACTIVE" } },
              },
            });
      await db.billingAccount.upsert({
        where: { tenantId: userTenant.id },
        update: { billingStatus: "ACTIVE" },
        create: { tenantId: userTenant.id, billingStatus: "ACTIVE" },
      });
      await db.tenantMembership.upsert({
        where: { tenantId_userId: { tenantId: userTenant.id, userId: user.id } },
        update: { role: "OWNER" },
        create: {
          tenantId: userTenant.id,
          userId: user.id,
          role: "OWNER",
        },
      });
      await db.tenantMembership.deleteMany({
        where: { userId: user.id, tenantId: { not: userTenant.id } },
      });
      tenantIdsToProvision.add(userTenant.id);
      if (userTenant.id === tenant.id) {
        userMappings.push({ username: normalized, userId: user.id });
      }
    }
  }

  await db.$disconnect();
  await provisionTenant(tenant.id, { preserveLegacyData: true });
  for (const tenantId of tenantIdsToProvision) {
    if (tenantId !== tenant.id) await provisionTenant(tenantId);
  }
  const tenantDatabase = new DatabaseSync(resolve(tenantDirectory(tenant.storageKey), "tenant.db"));
  try {
    const tables = new Set(
      (tenantDatabase.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>).map(
        (row) => row.name,
      ),
    );
    for (const mapping of userMappings) {
      for (const table of ["consultas_placa", "checklists", "ordens_servico"]) {
        if (tables.has(table)) {
          tenantDatabase
            .prepare(`UPDATE "${table}" SET usuario = ? WHERE lower(usuario) = ?`)
            .run(mapping.userId, mapping.username);
        }
      }
    }
  } finally {
    tenantDatabase.close();
  }
  console.log(`Control plane pronto. Tenant local: ${tenant.id}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
