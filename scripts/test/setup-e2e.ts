import { scryptSync } from "node:crypto";
import {
  copyFileSync,
  mkdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { PrismaClient as ControlPrismaClient } from "../../generated/control";

const root = resolve(process.cwd(), ".tmp", "e2e");
const dataRoot = resolve(root, "data");
const controlPath = resolve(root, "control.db");
const storageKey = "11111111-1111-4111-8111-111111111111";
const tenantPath = resolve(dataRoot, "tenants", storageKey, "tenant.db");

async function main() {
  if (!root.startsWith(resolve(process.cwd(), ".tmp"))) {
    throw new Error("unsafe_e2e_path");
  }
  rmSync(root, { recursive: true, force: true });
  mkdirSync(resolve(dataRoot, "tenants", storageKey), { recursive: true });

  const database = new DatabaseSync(controlPath);
  database.exec(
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
  database.close();
  copyFileSync(resolve(process.cwd(), "prisma", "dev.db"), tenantPath);

  const control = new ControlPrismaClient({
    datasourceUrl: `file:${controlPath.replace(/\\/g, "/")}`,
  });
  const salt = Buffer.from("novomec-e2e-salt");
  const passwordHash = `s2.${salt.toString("base64url")}.${scryptSync(
    "qa-password",
    salt,
    64,
  ).toString("base64url")}`;
  await control.tenant.create({
    data: {
      id: "e2e-tenant",
      name: "Oficina QA",
      slug: "oficina-local",
      storageKey,
      status: "ACTIVE",
      billingExempt: true,
      provisionedAt: new Date(),
      billing: { create: { billingStatus: "ACTIVE" } },
      memberships: {
        create: {
          role: "OWNER",
          user: {
            create: {
              username: "qa",
              email: "qa@legacy.novomec.local",
              emailNormalized: "qa@legacy.novomec.local",
              name: "QA",
              passwordHash,
              passwordAlgorithm: "scrypt_legacy",
              status: "ACTIVE",
              emailVerifiedAt: new Date(),
            },
          },
        },
      },
    },
  });
  await control.$disconnect();
  console.log("Ambiente E2E isolado pronto.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
