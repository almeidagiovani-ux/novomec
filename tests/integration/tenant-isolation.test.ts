import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

type TenantRuntime = typeof import("@/lib/tenant-db");
type ControlRuntime = typeof import("@/lib/control-db");

const testRoot = resolve(process.cwd(), ".tmp", `tenant-isolation-${randomUUID()}`);
const controlPath = resolve(testRoot, "control.db");
const tenantIds = [randomUUID(), randomUUID()];
const storageKeys = [randomUUID(), randomUUID()];
let tenantRuntime: TenantRuntime;
let controlRuntime: ControlRuntime;

function createProbeDatabase(storageKey: string, value: string) {
  const directory = resolve(testRoot, "tenants", storageKey);
  mkdirSync(directory, { recursive: true });
  const database = new DatabaseSync(resolve(directory, "tenant.db"));
  database.exec("CREATE TABLE isolation_probe (value TEXT NOT NULL)");
  database.prepare("INSERT INTO isolation_probe (value) VALUES (?)").run(value);
  database.close();
}

beforeAll(async () => {
  mkdirSync(testRoot, { recursive: true });
  const control = new DatabaseSync(controlPath);
  control.exec(
    readFileSync(
      resolve(
        process.cwd(),
        "prisma",
        "control",
        "migrations",
        "20260729010000_control_plane",
        "migration.sql",
      ),
      "utf8",
    ),
  );
  control.close();
  createProbeDatabase(storageKeys[0]!, "tenant-a");
  createProbeDatabase(storageKeys[1]!, "tenant-b");

  process.env.CONTROL_DATABASE_URL = `file:${controlPath.replace(/\\/g, "/")}`;
  process.env.NOVOMEC_DATA_ROOT = testRoot;
  delete (globalThis as { novomecControlDb?: unknown }).novomecControlDb;
  controlRuntime = await import("@/lib/control-db");
  tenantRuntime = await import("@/lib/tenant-db");

  for (let index = 0; index < tenantIds.length; index += 1) {
    await controlRuntime.controlDb.tenant.create({
      data: {
        id: tenantIds[index]!,
        name: `Tenant ${index + 1}`,
        slug: `tenant-${index + 1}`,
        storageKey: storageKeys[index]!,
        status: "ACTIVE",
        provisionedAt: new Date(),
      },
    });
  }
});

afterAll(async () => {
  for (const tenantId of tenantIds) {
    await tenantRuntime.disconnectTenantClient(tenantId);
  }
  await controlRuntime.controlDb.$disconnect();
  delete process.env.CONTROL_DATABASE_URL;
  delete process.env.NOVOMEC_DATA_ROOT;
  if (!testRoot.startsWith(resolve(process.cwd(), ".tmp"))) {
    throw new Error("unsafe_test_cleanup_path");
  }
  rmSync(testRoot, { recursive: true, force: true });
});

describe("isolamento físico de tenants", () => {
  it("resolve cada tenant exclusivamente pelo registro central", async () => {
    const values = await Promise.all(
      tenantIds.map((tenantId) =>
        tenantRuntime.withTenantContext(tenantId, async () => {
          const rows = await tenantRuntime
            .tenantDbFromContext()
            .$queryRawUnsafe<Array<{ value: string }>>("SELECT value FROM isolation_probe");
          return rows[0]?.value;
        }),
      ),
    );
    expect(values).toEqual(["tenant-a", "tenant-b"]);
  });

  it("recusa acesso ao banco sem contexto de tenant", () => {
    expect(() => tenantRuntime.tenantDbFromContext()).toThrow("tenant_context_required");
  });

  it("recusa tenant que não existe no control plane", async () => {
    await expect(
      tenantRuntime.getTenantDb("tenant-inventado-pelo-request"),
    ).rejects.toThrow("tenant_not_provisioned");
  });
});
