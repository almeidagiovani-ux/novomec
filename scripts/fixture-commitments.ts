import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { and, eq, inArray } from "drizzle-orm";
import { connect } from "../src/db/client";
import { commitmentEvents, commitments, functionCatalog, users, vacancies, vacancyInterests } from "../src/db/schema";
import { createVacancyForUser, expressInterestForUser } from "../src/server/vacancies";

const TITLE = "QA local · compromisso bilateral fictício";
const mode = process.argv[2];

function localDatePlus(days: number) {
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year ?? 2026, (month ?? 1) - 1, (day ?? 1) + days, 12)).toISOString().slice(0, 10);
}

async function main() {
  if (process.env.DATABASE_URL) throw new Error("Execute sem DATABASE_URL herdada; o script usa apenas .env.local.");
  if (existsSync(".env.local")) loadEnvFile(".env.local");
  const url = new URL(process.env.DATABASE_URL ?? "");
  if (url.protocol !== "postgres:" || url.hostname !== "127.0.0.1" || url.pathname !== "/novomec_demo") {
    throw new Error("Fixture restrita ao banco fictício local novomec_demo.");
  }
  if (process.env.DEMO_MODE !== "true") throw new Error("Ative DEMO_MODE somente na configuração local antes de preparar a fixture.");
  Reflect.set(process.env, "NODE_ENV", "development");
  const { db, sql } = connect(url.href);
  try {
    const [owner] = await db.select({ demo: users.demo, hirer: users.hirer }).from(users).where(eq(users.id, "demo-contratante")).limit(1);
    const [worker] = await db.select({ demo: users.demo, worker: users.worker }).from(users).where(eq(users.id, "demo-trabalhador")).limit(1);
    assert.ok(owner?.demo && owner.hirer && worker?.demo && worker.worker, "as duas contas demo seed precisam existir e manter seus modos");

    const staleIds = (await db.select({ id: vacancies.id }).from(vacancies)
      .where(and(eq(vacancies.ownerUserId, "demo-contratante"), eq(vacancies.title, TITLE)))).map((item) => item.id);
    if (staleIds.length) await cleanFixture(db, staleIds);

    if (mode === "clean") {
      console.log("Fixture fictícia da Fase 4 removida do banco demo local.");
      return;
    }
    if (mode !== "seed") throw new Error("Use o comando seed ou clean.");

    const [garcom] = await db.select({ slug: functionCatalog.slug }).from(functionCatalog)
      .where(eq(functionCatalog.slug, "garcom")).limit(1);
    assert.ok(garcom, "execute npm run db:seed antes de preparar a fixture");
    const workDate = localDatePlus(5);
    const closesOn = localDatePlus(4);
    const created = await createVacancyForUser("demo-contratante", {
      title: TITLE,
      type: "diaria",
      functionSlug: garcom.slug,
      description: "Turno fictício local para revisar seleção e aceite bilateral.",
      workDate,
      startsAt: "18:00",
      endsAt: "23:00",
      endsNextDay: false,
      amount: "180,00",
      closesOn,
      publishWorkplaceAddress: false,
    });
    if (!created.ok) throw new Error(Object.values(created.errors).join(" ") || "Não foi possível criar a vaga fictícia.");
    const interest = await expressInterestForUser("demo-trabalhador", created.id);
    if (!interest.ok) {
      await cleanFixture(db, [created.id]);
      throw new Error("A conta de demonstração do profissional precisa de função e disponibilidade válidas.");
    }
    console.log(`Fixture pronta: ${TITLE}; data ${workDate}, Garçom, 18h–23h, R$ 180,00, local Centro · Limeira sem rua pública.`);
    console.log(`Como contratante, abra /vagas/minhas/${created.id}/candidaturas. Como trabalhador, confira /vagas/interesses e depois /compromissos.`);
    console.log("Após revisar, execute npm run fixture:commitments -- clean para apagar somente a vaga, interesse, compromisso e eventos desta fixture.");
  } finally {
    await sql.end();
  }
}

async function cleanFixture(db: ReturnType<typeof connect>["db"], ids: string[]) {
  if (!ids.length) return;
  const rows = await db.select({ id: commitments.id }).from(commitments).where(inArray(commitments.vacancyId, ids));
  const commitmentIds = rows.map((row) => row.id);
  await db.transaction(async (tx) => {
    if (commitmentIds.length) {
      await tx.delete(commitmentEvents).where(inArray(commitmentEvents.commitmentId, commitmentIds));
      await tx.delete(commitments).where(inArray(commitments.id, commitmentIds));
    }
    await tx.delete(vacancyInterests).where(inArray(vacancyInterests.vacancyId, ids));
    await tx.delete(vacancies).where(inArray(vacancies.id, ids));
  });
}

main().then(() => process.exit(0)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Falha ao preparar fixture fictícia.");
  process.exit(1);
});
