import { resolve } from "node:path";

import { PrismaClient as ControlPrismaClient } from "@/generated/control";

const globalControl = globalThis as unknown as {
  novomecControlDb?: ControlPrismaClient;
};

function controlDatabaseUrl(): string {
  const configured = process.env.CONTROL_DATABASE_URL?.trim();
  if (configured) return configured;
  return `file:${resolve(
    /* turbopackIgnore: true */ process.cwd(),
    "data",
    "control",
    "control.db",
  ).replace(/\\/g, "/")}`;
}

export const controlDb =
  globalControl.novomecControlDb ??
  new ControlPrismaClient({
    datasourceUrl: controlDatabaseUrl(),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalControl.novomecControlDb = controlDb;
}
