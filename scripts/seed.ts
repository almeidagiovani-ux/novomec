import { loadEnvFile } from "node:process";
import { existsSync } from "node:fs";
import { connect } from "../src/db/client";
import { availabilityWindows, establishments, profiles, users, workerFunctions } from "../src/db/schema";

async function seed() {
  if (existsSync(".env.local")) loadEnvFile(".env.local");
  const url = new URL(process.env.DATABASE_URL ?? "");
  if (url.hostname !== "127.0.0.1" || !["/novomec_demo", "/novomec_dev", "/novomec_test"].includes(url.pathname)) {
    throw new Error("O seed requer um dos bancos locais novomec_demo, novomec_dev ou novomec_test.");
  }
  const { db, sql } = connect(url.href);
  try {
    if (url.pathname === "/novomec_demo") {
      await db.insert(users).values([
        { id: "demo-trabalhador", name: "Lia · demonstração", worker: true, demo: true },
        { id: "demo-contratante", name: "Rui · demonstração", hirer: true, demo: true },
      ]).onConflictDoNothing();
      await db.insert(profiles).values([
        { userId: "demo-trabalhador", createdAt: new Date(), displayName: "Lia Monteiro", city: "Limeira", neighborhood: "Centro", bio: "Profissional fictícia para a demonstração local." },
        { userId: "demo-contratante", displayName: "Rui Nascimento", city: "Limeira", neighborhood: "Centro", bio: "Contratante fictício para a demonstração local." },
      ]).onConflictDoUpdate({ target: profiles.userId, set: { createdAt: new Date() } });
      await db.insert(establishments).values({
        userId: "demo-contratante", name: "Bistrô Estação", city: "Limeira", neighborhood: "Centro",
      }).onConflictDoNothing();
      await db.insert(workerFunctions).values([
        { userId: "demo-trabalhador", functionSlug: "garcom", level: "experiente", active: true },
        { userId: "demo-trabalhador", functionSlug: "auxiliar-de-cozinha", level: "intermediario", active: true },
      ]).onConflictDoNothing();
      await db.insert(availabilityWindows).values([
        { userId: "demo-trabalhador", weekday: 5, startsAt: "18:00", endsAt: "23:00" },
        { userId: "demo-trabalhador", weekday: 6, startsAt: "12:00", endsAt: "22:00" },
      ]).onConflictDoNothing();
    }
    console.log(url.pathname === "/novomec_demo" ? "Contas fictícias disponíveis; catálogo instalado pelas migrações." : "Nenhuma conta de demonstração criada; catálogo instalado pelas migrações.");
  } finally {
    await sql.end();
  }
}

seed().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Falha no seed.");
  process.exitCode = 1;
});
