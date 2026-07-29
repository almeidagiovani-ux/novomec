import { AsyncLocalStorage } from "node:async_hooks";
import { resolve, sep } from "node:path";

import { PrismaClient } from "@prisma/client";

import { controlDb } from "@/lib/control-db";

type TenantContext = {
  tenantId: string;
  db: PrismaClient;
};

type CachedClient = {
  client: PrismaClient;
  usedAt: number;
};

const MAX_CLIENTS = 20;
const context = new AsyncLocalStorage<TenantContext>();
const globalTenantClients = globalThis as unknown as {
  novomecTenantClients?: Map<string, CachedClient>;
};
const clients = globalTenantClients.novomecTenantClients ?? new Map<string, CachedClient>();
globalTenantClients.novomecTenantClients = clients;

function dataRoot(): string {
  return resolve(
    /* turbopackIgnore: true */ process.cwd(),
    process.env.NOVOMEC_DATA_ROOT?.trim() || "data",
  );
}

function tenantDatabasePath(storageKey: string): string {
  if (!/^[0-9a-f-]{36}$/i.test(storageKey)) throw new Error("invalid_tenant_storage_key");
  const tenantsRoot = resolve(dataRoot(), "tenants");
  const databasePath = resolve(tenantsRoot, storageKey, "tenant.db");
  if (!databasePath.startsWith(`${tenantsRoot}${sep}`)) throw new Error("tenant_path_escape");
  return databasePath;
}

async function evictOldestClient(): Promise<void> {
  if (clients.size < MAX_CLIENTS) return;
  const oldest = [...clients.entries()].sort((left, right) => left[1].usedAt - right[1].usedAt)[0];
  if (!oldest) return;
  clients.delete(oldest[0]);
  await oldest[1].client.$disconnect();
}

export async function getTenantDb(tenantId: string): Promise<PrismaClient> {
  const cached = clients.get(tenantId);
  if (cached) {
    cached.usedAt = Date.now();
    return cached.client;
  }

  const tenant = await controlDb.tenant.findUnique({
    where: { id: tenantId },
    select: { storageKey: true, status: true, provisionedAt: true },
  });
  if (!tenant || !tenant.provisionedAt || tenant.status === "PROVISIONING_FAILED") {
    throw new Error("tenant_not_provisioned");
  }

  await evictOldestClient();
  const client = new PrismaClient({
    datasourceUrl: `file:${tenantDatabasePath(tenant.storageKey).replace(/\\/g, "/")}`,
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
  clients.set(tenantId, { client, usedAt: Date.now() });
  return client;
}

export async function withTenantContext<T>(
  tenantId: string,
  callback: () => Promise<T>,
): Promise<T> {
  const client = await getTenantDb(tenantId);
  return context.run({ tenantId, db: client }, callback);
}

export function tenantDbFromContext(): PrismaClient {
  const store = context.getStore();
  if (!store) throw new Error("tenant_context_required");
  return store.db;
}

export function tenantIdFromContext(): string {
  const store = context.getStore();
  if (!store) throw new Error("tenant_context_required");
  return store.tenantId;
}

export async function disconnectTenantClient(tenantId: string): Promise<void> {
  const cached = clients.get(tenantId);
  if (!cached) return;
  clients.delete(tenantId);
  await cached.client.$disconnect();
}
