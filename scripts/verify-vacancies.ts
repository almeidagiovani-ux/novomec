import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { loadEnvFile } from "node:process";
import { and, eq, inArray } from "drizzle-orm";
import { connect } from "../src/db/client";
import { availabilityWindows, establishments, profiles, users, vacancies, workerFunctions } from "../src/db/schema";

function localDatePlus(days: number) {
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const [year, month, day] = date.split("-").map(Number);
  const next = new Date(Date.UTC(year ?? 2026, (month ?? 1) - 1, (day ?? 1) + days, 12));
  return next.toISOString().slice(0, 10);
}

async function verify() {
  if (process.env.DATABASE_URL) throw new Error("Execute esta verificação sem DATABASE_URL herdada; ela lê .env.local.");
  loadEnvFile(".env.local");
  const url = new URL(process.env.DATABASE_URL ?? "");
  if (url.hostname !== "127.0.0.1" || url.pathname !== "/novomec_demo") {
    throw new Error("A verificação requer o banco local fictício novomec_demo.");
  }
  Reflect.set(process.env, "NODE_ENV", "development");

  const ownerId = `verify-vacancy-${randomUUID()}`;
  const otherId = `verify-vacancy-${randomUUID()}`;
  const workerId = `verify-vacancy-worker-${randomUUID()}`;
  const demoId = `verify-vacancy-${randomUUID()}`;
  const { db, sql } = connect(url.href);
  try {
    await db.insert(users).values([
      { id: ownerId, name: "Contratante fictício", hirer: true, demo: false },
      { id: otherId, name: "Conta alheia fictícia", hirer: false, demo: false },
      { id: workerId, name: "Profissional fictício", worker: true, demo: false },
      { id: demoId, name: "Conta demo fictícia", hirer: true, demo: true },
    ]);
    await db.insert(profiles).values([
      {
        userId: ownerId,
        displayName: "Titular fictício",
        city: "Limeira",
        neighborhood: "Centro",
        postalCode: "00000-000",
        street: "Rua Residencial Privada",
        streetNumber: "999",
        complement: "Casa de teste",
        state: "SP",
      },
      { userId: workerId, displayName: "Profissional de teste", city: "Limeira", neighborhood: "Centro" },
    ]);
    await db.insert(establishments).values({
      userId: ownerId,
      name: "Bistrô de Verificação",
      city: "Limeira",
      neighborhood: "Centro",
      postalCode: "11111-111",
      street: "Avenida Comercial Fictícia",
      streetNumber: "101",
      complement: "Salão de teste",
      state: "SP",
    });
    await db.insert(establishments).values({
      userId: demoId,
      name: "Estabelecimento Demo Fictício",
      city: "Limeira",
      neighborhood: "Centro",
    });

    const {
      createVacancyForUser,
      listMapVacancySignals,
      listOpenVacancies,
      closeVacancyForUser,
      listVacanciesForOwner,
      getOpenVacancyById,
      expressInterestForUser,
      interestStatusForUser,
      listInterestsForWorker,
      withdrawInterestForUser,
    } = await import("../src/server/vacancies");
    const functions = await import("../src/domain/profile-functions");
    const functionSlug = functions.profileFunctions.find((item) => item.slug === "garcom")?.slug;
    assert.ok(functionSlug, "o catálogo deve conter a função ativa Garçom");
    await db.insert(workerFunctions).values({ userId: workerId, functionSlug, level: "experiente", active: true });
    await db.insert(availabilityWindows).values({ userId: workerId, weekday: 5, startsAt: "18:00", endsAt: "23:00" });
    const makeDraft = (input: { title: string; type?: "diaria" | "fixa"; publishAddress?: boolean }) => ({
      title: input.title,
      type: input.type ?? "diaria",
      functionSlug,
      description: "Atendimento de salão em turno de exemplo para verificação local.",
      workDate: localDatePlus(4),
      startsAt: "18:00",
      endsAt: "23:00",
      endsNextDay: false,
      amount: input.type === "fixa" ? "2.400,00" : "180,00",
      closesOn: localDatePlus(3),
      publishWorkplaceAddress: input.publishAddress ?? false,
    });

    const privateResult = await createVacancyForUser(ownerId, makeDraft({ title: "Garçom privado fictício" }));
    const publicResult = await createVacancyForUser(ownerId, makeDraft({ title: "Garçom público fictício", publishAddress: true }));
    const fixedResult = await createVacancyForUser(ownerId, makeDraft({ title: "Garçom fixo fictício", type: "fixa" }));
    assert.equal(privateResult.ok, true);
    assert.equal(publicResult.ok, true);
    assert.equal(fixedResult.ok, true);
    if (!privateResult.ok || !publicResult.ok || !fixedResult.ok) return;

    const unauthorizedRole = await createVacancyForUser(otherId, makeDraft({ title: "Sem modo de contratação" }));
    assert.equal(unauthorizedRole.ok, false, "sem o modo Contratante a vaga não pode ser publicada");
    const demoPosting = await createVacancyForUser(demoId, makeDraft({ title: "Exemplo demo fictício" }));
    assert.equal(demoPosting.ok, true, "a conta fictícia pode testar publicação apenas no ambiente local");
    if (!demoPosting.ok) return;

    const [privateRow] = await db.select().from(vacancies).where(eq(vacancies.id, privateResult.id));
    const [publicRow] = await db.select().from(vacancies).where(eq(vacancies.id, publicResult.id));
    assert.equal(privateRow?.workplaceAddress, null, "o endereço comercial é privado por padrão");
    assert.equal(publicRow?.workplaceAddress, "Avenida Comercial Fictícia, 101, Salão de teste, Centro, Limeira - SP");
    assert.notEqual(publicRow?.workplaceAddress?.includes("Rua Residencial Privada"), true, "o endereço residencial não pode ser usado na vaga");

    const open = await listOpenVacancies({ type: "diaria", functionSlug });
    assert.deepEqual(new Set(open.map((item) => item.id)), new Set([privateResult.id, publicResult.id, demoPosting.id]));
    const demoLocal = await listOpenVacancies({ search: "Estabelecimento Demo Fictício" });
    assert.equal(demoLocal.length, 1);
    assert.equal(demoLocal[0]?.demo, true, "a publicação demo fica explicitamente marcada");
    assert.equal((await listOpenVacancies({ search: "Bistrô de Verificação" })).length, 3);
    assert.equal((await listOpenVacancies({ type: "fixa" })).length, 1);
    assert.equal(open.some((item) => item.workplaceAddress?.includes("Rua Residencial Privada")), false);
    const signals = await listMapVacancySignals();
    assert.equal(signals.some((item) => item.workplaceAddress?.includes("Rua Residencial Privada")), false);
    assert.equal(signals.some((item) => item.ownerUserId === demoId), false, "dados de demonstração nunca são sinais do mapa público");

    const previousNodeEnv = process.env.NODE_ENV;
    const previousDemoMode = process.env.DEMO_MODE;
    try {
      Reflect.set(process.env, "NODE_ENV", "production");
      Reflect.set(process.env, "DEMO_MODE", "false");
      assert.equal((await listOpenVacancies({ search: "Estabelecimento Demo Fictício" })).length, 0, "dados demo ficam ocultos fora do ambiente local habilitado");
    } finally {
      if (previousNodeEnv === undefined) Reflect.deleteProperty(process.env, "NODE_ENV"); else Reflect.set(process.env, "NODE_ENV", previousNodeEnv);
      if (previousDemoMode === undefined) Reflect.deleteProperty(process.env, "DEMO_MODE"); else Reflect.set(process.env, "DEMO_MODE", previousDemoMode);
    }

    const detail = await getOpenVacancyById(publicResult.id);
    assert.equal(detail?.title, "Garçom público fictício", "o trabalhador consegue abrir os detalhes da vaga publicada");
    assert.equal(detail?.workplaceAddress?.includes("Rua Residencial Privada"), false, "os detalhes nunca usam endereço residencial");
    assert.equal((await expressInterestForUser(workerId, publicResult.id)).ok, true, "perfil compatível consegue demonstrar interesse");
    assert.equal(await interestStatusForUser(workerId, publicResult.id), "ativo");
    assert.equal((await expressInterestForUser(workerId, publicResult.id)).ok, true, "reenvio continua idempotente");
    assert.equal((await listInterestsForWorker(workerId)).filter((item) => item.vacancyId === publicResult.id).length, 1, "interesse é único por vaga e trabalhador");
    assert.equal(await withdrawInterestForUser(workerId, publicResult.id), true, "o trabalhador pode retirar interesse");
    assert.equal(await interestStatusForUser(workerId, publicResult.id), "retirado");
    assert.equal(await withdrawInterestForUser(workerId, publicResult.id), false, "não existe uma segunda retirada ativa");
    assert.equal((await expressInterestForUser(workerId, publicResult.id)).ok, true, "o trabalhador pode reaplicar enquanto a vaga está aberta");
    assert.equal(await interestStatusForUser(workerId, publicResult.id), "ativo");

    await db.update(vacancies).set({ closesAt: new Date(Date.now() - 60_000) }).where(eq(vacancies.id, fixedResult.id));
    assert.equal(await getOpenVacancyById(fixedResult.id), null, "vaga fora do prazo não abre como oportunidade atual");
    assert.equal((await expressInterestForUser(workerId, fixedResult.id)).ok, false, "vaga expirada não aceita interesse");

    assert.equal(await closeVacancyForUser(otherId, privateResult.id), false, "outra conta não pode encerrar a vaga");
    assert.equal(await closeVacancyForUser(ownerId, privateResult.id), true);
    assert.equal((await listOpenVacancies()).some((item) => item.id === privateResult.id), false);
    const mine = await listVacanciesForOwner(ownerId);
    assert.equal(mine.find((item) => item.id === privateResult.id)?.status, "cancelada");
    console.log("Vagas no PostgreSQL local: publicação, filtros, detalhes, interesse único/retirável, expiração, isolamento demo, endereço comercial opcional, privacidade residencial e encerramento por titular verificados.");
  } finally {
    await db.delete(users).where(and(inArray(users.id, [ownerId, otherId, workerId, demoId])));
    await sql.end();
  }
}

verify().then(() => process.exit(0)).catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
