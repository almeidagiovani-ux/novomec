import { randomUUID } from "node:crypto";

import { controlDb } from "../../lib/control-db";
import { audit } from "../../features/audit/audit.service";
import { provisionTenant } from "../../features/tenants/provisioning.service";

const TESTERS = [
  { username: "amaro", tenantName: "Oficina Amaro" },
  { username: "james", tenantName: "Oficina James" },
  { username: "gabriela", tenantName: "Oficina Gabriela" },
  { username: "adriano", tenantName: "Oficina Adriano" },
] as const;

async function isolateTester(username: string, tenantName: string) {
  const user = await controlDb.user.findUnique({ where: { username } });
  if (!user) throw new Error(`user_not_found:${username}`);

  const slug = `oficina-${username}`;
  const tenant = await controlDb.tenant.upsert({
    where: { slug },
    update: {
      name: tenantName,
      billingExempt: true,
    },
    create: {
      name: tenantName,
      slug,
      storageKey: randomUUID(),
      status: "PROVISIONING",
      billingExempt: true,
      billing: { create: { billingStatus: "ACTIVE" } },
    },
  });
  await controlDb.billingAccount.upsert({
    where: { tenantId: tenant.id },
    update: { billingStatus: "ACTIVE" },
    create: { tenantId: tenant.id, billingStatus: "ACTIVE" },
  });
  await provisionTenant(tenant.id, { actorUserId: user.id });

  await controlDb.$transaction([
    controlDb.tenantMembership.upsert({
      where: { tenantId_userId: { tenantId: tenant.id, userId: user.id } },
      update: { role: "OWNER" },
      create: { tenantId: tenant.id, userId: user.id, role: "OWNER" },
    }),
    controlDb.tenantMembership.deleteMany({
      where: { userId: user.id, tenantId: { not: tenant.id } },
    }),
    controlDb.session.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);
  await audit({
    tenantId: tenant.id,
    actorUserId: user.id,
    action: "LEGACY_TESTER_TENANT_ISOLATED",
    entityType: "Tenant",
    entityId: tenant.id,
    metadata: { username },
  });
  return { username, tenant: tenantName, slug };
}

async function main() {
  const result = [];
  for (const tester of TESTERS) {
    result.push(await isolateTester(tester.username, tester.tenantName));
  }
  console.log(JSON.stringify(result));
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => controlDb.$disconnect());
