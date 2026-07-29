import type { PrismaClient } from "@prisma/client";

import { tenantDbFromContext } from "@/lib/tenant-db";

export const db = new Proxy({} as PrismaClient, {
  get(_target, property) {
    const client = tenantDbFromContext() as unknown as Record<PropertyKey, unknown>;
    const value = client[property];
    return typeof value === "function" ? value.bind(client) : value;
  },
});
