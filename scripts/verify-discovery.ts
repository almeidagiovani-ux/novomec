import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { loadEnvFile } from "node:process";
import { eq, inArray } from "drizzle-orm";
import { connect } from "../src/db/client";
import { availabilityExceptions, availabilityWindows, establishments, functionCatalog, profiles, sessions, users, vacancies, workerFunctions } from "../src/db/schema";

async function verify() {
  if (process.env.DATABASE_URL) throw new Error("Execute esta verificação sem DATABASE_URL herdada; ela lê .env.local.");
  loadEnvFile(".env.local");
  const databaseUrl = new URL(process.env.DATABASE_URL ?? "");
  if (databaseUrl.hostname !== "127.0.0.1" || databaseUrl.pathname !== "/novomec_demo") {
    throw new Error("A verificação requer exclusivamente o banco local fictício novomec_demo.");
  }
  Reflect.set(process.env, "NODE_ENV", "development");
  Reflect.set(process.env, "DEMO_MODE", "true");

  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const contractorId = `verify-discovery-hirer-${randomUUID()}`;
  const workerOnlyId = `verify-discovery-worker-only-${randomUUID()}`;
  const workerIds = Array.from({ length: 15 }, () => `verify-discovery-worker-${randomUUID()}`);
  const sessionTokens = [randomBytes(32).toString("hex"), randomBytes(32).toString("hex")];
  const allUserIds = [contractorId, workerOnlyId, ...workerIds];
  const base = "http://127.0.0.1:3000";
  const city = `Limeira QA${suffix}`;
  const neighborhood = `Centro QA${suffix}`;
  const privateMarker = `PRIVATE-DISCOVERY-${suffix}`;
  const { db, sql } = connect(databaseUrl.href);

  try {
    const [garcom] = await db.select({ slug: functionCatalog.slug }).from(functionCatalog)
      .where(eq(functionCatalog.slug, "garcom")).limit(1);
    assert.ok(garcom, "o catálogo precisa ter a função Garçom ativa");
    const now = new Date();
    await db.insert(users).values([
      { id: contractorId, name: "Contratante QA fictício", email: `hirer-${suffix}@example.invalid`, hirer: true, demo: true },
      { id: workerOnlyId, name: "Trabalhador QA fictício", email: `worker-only-${suffix}@example.invalid`, worker: true, demo: true },
      ...workerIds.map((id, index) => ({ id, name: `Profissional QA ${String(index + 1).padStart(2, "0")}`, email: `worker-${suffix}-${index}@example.invalid`, worker: true, demo: true })),
    ]);
    await db.insert(profiles).values([
      { userId: contractorId, displayName: "Contratante QA", city: "Limeira", neighborhood: "Centro" },
      { userId: workerOnlyId, displayName: "Trabalhador QA", city: "Limeira", neighborhood: "Centro" },
      ...workerIds.map((id, index) => ({
        userId: id,
        createdAt: index < 6 ? new Date(now.getTime() - index * 3_600_000) : null,
        displayName: `Profissional QA ${String(index + 1).padStart(2, "0")}`,
        city,
        neighborhood: index === 14 ? `Vila QA${suffix}` : neighborhood,
        postalCode: "00000-000",
        street: `${privateMarker}-${index}`,
        streetNumber: "998",
        bio: `Contato privado ${privateMarker} não deve vazar pela apresentação livre.`,
      })),
    ]);
    await db.insert(establishments).values({ userId: contractorId, name: `Bistrô QA ${suffix}`, city: "Limeira", neighborhood: "Centro" });
    await db.insert(sessions).values([
      { sessionToken: sessionTokens[0], userId: contractorId, expires: new Date(now.getTime() + 60 * 60_000) },
      { sessionToken: sessionTokens[1], userId: workerOnlyId, expires: new Date(now.getTime() + 60 * 60_000) },
    ]);
    await db.insert(workerFunctions).values([
      ...workerIds.map((userId) => ({ userId, functionSlug: garcom.slug, level: "intermediario" as const, active: true })),
      { userId: workerOnlyId, functionSlug: garcom.slug, level: "iniciante" as const, active: true },
    ]);
    await db.insert(availabilityWindows).values([
      ...workerIds.map((userId) => ({ userId, weekday: 5, startsAt: "18:00", endsAt: "23:00", endsNextDay: false })),
      { userId: workerOnlyId, weekday: 5, startsAt: "18:00", endsAt: "23:00", endsNextDay: false },
    ]);
    await db.insert(availabilityExceptions).values({ userId: workerIds[5]!, date: "2026-12-11", kind: "indisponivel", startsAt: null, endsAt: null, endsNextDay: false });

    const contractorCookie = `authjs.session-token=${sessionTokens[0]}`;
    const workerCookie = `authjs.session-token=${sessionTokens[1]}`;
    const query = new URLSearchParams({
      function: "garcom", city, neighborhood, date: "2026-12-11", startsAt: "18:00", endsAt: "23:00",
    });
    const recommendations = await fetch(`${base}/profissionais?${query}`, { headers: { cookie: contractorCookie } });
    assert.equal(recommendations.status, 200, "o contratante deve abrir a busca de profissionais");
    const firstPageHtml = await recommendations.text();
    const visibleText = (html: string) => html.replace(/<!--[^]*?-->/g, " ").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
    const firstPageText = visibleText(firstPageHtml);
    assert.ok(firstPageText.includes("13 perfis compatíveis"), "filtros e exceção datada devem reduzir 14 perfis para 13");
    assert.ok(firstPageText.includes("Página 1 de 2"), "a lista deve paginar em 12 resultados");
    assert.ok(firstPageText.includes("Posição reservada"), "a página deve identificar o espaço de exposição reservado");
    assert.ok(firstPageText.includes("Disponibilidade cobre o horário informado"));
    assert.ok(firstPageText.includes("Sem histórico de serviços confirmados na plataforma"));
    assert.ok(firstPageText.includes("Profissional QA 01"));
    for (const privateValue of [privateMarker, `worker-${suffix}-0@example.invalid`]) {
      assert.equal(firstPageHtml.includes(privateValue), false, `a busca não deve expor dado privado: ${privateValue}`);
    }
    assert.equal(firstPageText.includes("Vila QA"), false, "o filtro de bairro deve excluir o bairro diferente");

    const secondPage = await fetch(`${base}/profissionais?${query}&page=2`, { headers: { cookie: contractorCookie } });
    const secondPageHtml = await secondPage.text();
    const secondPageText = visibleText(secondPageHtml);
    assert.equal(secondPage.status, 200);
    assert.ok(secondPageText.includes("Página 2 de 2"));
    assert.ok(secondPageText.includes("Profissional QA"));

    const workerRedirect = await fetch(`${base}/profissionais`, { headers: { cookie: workerCookie }, redirect: "manual" });
    assert.ok([307, 308].includes(workerRedirect.status), "conta sem modo contratante não pode abrir indicações");
    assert.match(workerRedirect.headers.get("location") ?? "", /\/conta\/perfil/);
    const unauthenticatedRedirect = await fetch(`${base}/profissionais`, { redirect: "manual" });
    assert.ok([307, 308].includes(unauthenticatedRedirect.status), "visitante deve autenticar antes de ver pessoas indicadas");
    assert.match(unauthenticatedRedirect.headers.get("location") ?? "", /\/entrar/);
    const contractorAccount = await fetch(`${base}/conta`, { headers: { cookie: contractorCookie } });
    assert.ok(visibleText(await contractorAccount.text()).includes("Ver profissionais indicados"), "o atalho deve aparecer na conta contratante");
    const workerAccount = await fetch(`${base}/conta`, { headers: { cookie: workerCookie } });
    assert.equal(visibleText(await workerAccount.text()).includes("Ver profissionais indicados"), false, "o atalho não deve aparecer sem modo contratante");

    const ownerId = `verify-discovery-owner-${randomUUID()}`;
    allUserIds.push(ownerId);
    await db.insert(users).values({ id: ownerId, name: "Contratante de vagas QA", email: `owner-${suffix}@example.invalid`, hirer: true, demo: true });
    await db.insert(profiles).values({ userId: ownerId, displayName: "Contratante de vagas QA", city, neighborhood });
    const vacancyRows = Array.from({ length: 13 }, (_, index) => ({
      ownerUserId: ownerId,
      type: "diaria" as const,
      title: `Vaga QA ${suffix} ${String(index + 1).padStart(2, "0")}`,
      functionSlug: garcom.slug,
      description: `Descrição fictícia ${suffix} para teste de filtros e paginação.`,
      establishmentName: `Estabelecimento QA ${suffix}`,
      city,
      neighborhood,
      workplaceAddress: null,
      workDate: "2026-12-17",
      startsAt: "18:00",
      endsAt: "23:00",
      endsNextDay: false,
      amountCents: 18_000,
      closesAt: new Date("2026-12-17T20:00:00.000Z"),
    }));
    await db.insert(vacancies).values(vacancyRows);
    const vacancyQuery = new URLSearchParams({ function: "garcom", city, neighborhood, date: "2026-12-17", type: "diaria" });
    const workerVacancies = await fetch(`${base}/vagas?${vacancyQuery}`, { headers: { cookie: workerCookie } });
    const workerVacanciesHtml = await workerVacancies.text();
    const workerVacanciesText = visibleText(workerVacanciesHtml);
    assert.equal(workerVacancies.status, 200);
    assert.ok(workerVacanciesText.includes("13 vagas abertas"), "filtros de tipo, função, cidade, bairro e data devem limitar a lista");
    assert.ok(workerVacanciesText.includes("Página 1 de 2"));
    assert.ok(!workerVacanciesText.includes("Ative o modo contratante"), "trabalhador autenticado não recebe chamada para trocar de modo");
    assert.ok(workerVacanciesText.includes("Minhas candidaturas"));
    assert.equal(workerVacanciesText.includes("Minhas publicações"), false, "trabalhador não deve ver ação de contratante sem modo ativo");

    const contractorVacancies = await fetch(`${base}/vagas?${vacancyQuery}`, { headers: { cookie: contractorCookie } });
    const contractorVacanciesText = visibleText(await contractorVacancies.text());
    assert.ok(contractorVacanciesText.includes("Publicar uma vaga"));
    assert.ok(contractorVacanciesText.includes("Minhas publicações"));
    assert.equal(contractorVacanciesText.includes("Entrar para publicar"), false);

    console.log("Descoberta local via HTTP/SQL: filtros explicáveis, disponibilidade semanal e exceção, exposição reservada, paginação, privacidade de endereço/conta, proteção por modo e atalhos contextuais verificados com dados fictícios.");
  } finally {
    await db.delete(users).where(inArray(users.id, allUserIds));
    await sql.end();
  }
}

verify().then(() => process.exit(0)).catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
