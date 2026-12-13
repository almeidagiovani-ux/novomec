// Recorte T: jornada de confiança pós-turno no banco fictício local novomec_demo.
// Publicar → interesse → selecionar → aceitar (funções do servidor) → o turno "termina" (data movida
// para o passado só nesta conta fictícia) → relatar pelos dois lados no navegador → revelar → contestar.
// Uso: npm run verify:trust (com o next dev local em http://127.0.0.1:3000). Captura telas em docs/capturas/recorte-t.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { eq, inArray } from "drizzle-orm";
import { connect } from "../src/db/client";
import {
  availabilityWindows, commitmentEvents, commitments, establishments, functionCatalog, profiles, sessions,
  shiftReportContests, shiftReports, users, vacancies, vacancyInterests, workerFunctions,
} from "../src/db/schema";

function localDatePlus(days: number) {
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year ?? 2026, (month ?? 1) - 1, (day ?? 1) + days, 12)).toISOString().slice(0, 10);
}

async function verify() {
  if (process.env.DATABASE_URL) throw new Error("Execute sem DATABASE_URL herdada; o script lê somente .env.local.");
  loadEnvFile(".env.local");
  const databaseUrl = new URL(process.env.DATABASE_URL ?? "");
  if (databaseUrl.hostname !== "127.0.0.1" || databaseUrl.pathname !== "/novomec_demo") {
    throw new Error("Esta verificação requer exclusivamente o PostgreSQL fictício local novomec_demo.");
  }
  const origin = new URL(process.env.VERIFY_ORIGIN ?? "http://127.0.0.1:3000");
  if (origin.protocol !== "http:" || origin.hostname !== "127.0.0.1") throw new Error("A prévia de teste deve usar somente loopback HTTP.");
  Reflect.set(process.env, "NODE_ENV", "development");
  Reflect.set(process.env, "DEMO_MODE", "true");
  const captures = process.env.TRUST_CAPTURES ?? "docs/capturas/recorte-t";
  mkdirSync(captures, { recursive: true });

  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const hirerId = `verify-trust-hirer-${randomUUID()}`;
  const workerId = `verify-trust-worker-${randomUUID()}`;
  const strangerId = `verify-trust-stranger-${randomUUID()}`;
  const userIds = [hirerId, workerId, strangerId];
  const tokens = userIds.map(() => randomBytes(32).toString("hex"));
  const { db, sql } = connect(databaseUrl.href);
  const createdVacancyIds: string[] = [];
  const { chromium } = await import("playwright");
  const browser = await chromium.launch(process.env.CI ? {} : { channel: "msedge" });

  try {
    const now = new Date();
    const [garcom] = await db.select({ slug: functionCatalog.slug }).from(functionCatalog).where(eq(functionCatalog.slug, "garcom")).limit(1);
    assert.ok(garcom, "catálogo deve oferecer Garçom");
    await db.insert(users).values([
      { id: hirerId, name: `Contratante T ${suffix}`, email: `t-hirer-${suffix}@example.invalid`, hirer: true, demo: true },
      { id: workerId, name: `Profissional T ${suffix}`, email: `t-worker-${suffix}@example.invalid`, worker: true, demo: true },
      { id: strangerId, name: `Terceiro T ${suffix}`, email: `t-other-${suffix}@example.invalid`, worker: true, demo: true },
    ]);
    await db.insert(profiles).values([
      { userId: hirerId, displayName: `Contratante T ${suffix}`, city: "Limeira", neighborhood: "Centro" },
      { userId: workerId, displayName: `Bia T ${suffix}`, city: "Limeira", neighborhood: "Centro" },
      { userId: strangerId, displayName: `Terceiro T ${suffix}`, city: "Limeira", neighborhood: "Centro" },
    ]);
    await db.insert(establishments).values({ userId: hirerId, name: `Bistrô T ${suffix}`, city: "Limeira", neighborhood: "Centro", street: "Avenida Comercial Fictícia", streetNumber: "101", state: "SP" });
    await db.insert(workerFunctions).values([workerId, strangerId].map((userId) => ({ userId, functionSlug: garcom.slug, level: "experiente" as const, active: true })));
    await db.insert(availabilityWindows).values([workerId, strangerId].map((userId) => ({ userId, weekday: 5, startsAt: "18:00", endsAt: "23:00" })));
    await db.insert(sessions).values(userIds.map((userId, index) => ({ sessionToken: tokens[index]!, userId, expires: new Date(now.getTime() + 60 * 60_000) })));

    // 1. Publicar, demonstrar interesse, selecionar e aceitar pelas regras reais do servidor.
    const { createVacancyForUser, expressInterestForUser } = await import("../src/server/vacancies");
    const created = await createVacancyForUser(hirerId, {
      title: `Garçom T ${suffix}`, type: "diaria", functionSlug: garcom.slug, description: `Turno fictício do recorte T ${suffix}.`,
      workDate: localDatePlus(3), startsAt: "18:00", endsAt: "23:00", endsNextDay: false, amount: "180,00", closesOn: localDatePlus(2), publishWorkplaceAddress: true,
    });
    assert.ok(created.ok, "vaga fictícia publicada");
    if (!created.ok) return;
    createdVacancyIds.push(created.id);
    assert.ok((await expressInterestForUser(workerId, created.id)).ok, "interesse registrado");
    const [interest] = await db.select({ id: vacancyInterests.id }).from(vacancyInterests).where(eq(vacancyInterests.vacancyId, created.id));
    const { selectCandidateForOwner, acceptCommitmentForWorker } = await import("../src/server/commitments");
    assert.ok((await selectCandidateForOwner(hirerId, created.id, interest!.id)).ok, "contratante seleciona");
    const [commitment] = await db.select().from(commitments).where(eq(commitments.vacancyId, created.id));
    assert.ok(commitment, "compromisso criado");
    assert.ok((await acceptCommitmentForWorker(workerId, commitment.id)).ok, "profissional aceita");

    const { getReportContext, submitReport } = await import("../src/server/trust");
    assert.equal((await getReportContext(hirerId, commitment.id))?.phase, "aguardando", "antes do turno o relato não abre");
    assert.equal((await submitReport(hirerId, commitment.id, { attendance: "compareceu", punctuality: "sim", asAgreed: "sim" })).ok, false, "relato antes do fim é recusado");

    // 2. O turno passa: só nesta conta fictícia, o compromisso vai para anteontem.
    await db.update(commitments).set({ workDate: localDatePlus(-2) }).where(eq(commitments.id, commitment.id));
    assert.equal(await getReportContext(strangerId, commitment.id), null, "terceiro não vê o relato");

    const page = async (index: number, width = 390) => {
      const context = await browser.newContext({ viewport: { width, height: 860 }, deviceScaleFactor: 1 });
      await context.addCookies([{ name: "authjs.session-token", value: tokens[index]!, url: origin.origin }]);
      return { context, page: await context.newPage() };
    };
    const url = (path: string) => new URL(path, origin).toString();
    const relato = `/compromissos/${commitment.id}/relato`;

    // 3. Contratante: Início mostra o relato pendente; relata "faltou sem avisar".
    const hirer = await page(0);
    await hirer.page.goto(url("/conta"), { waitUntil: "networkidle", timeout: 120000 });
    assert.match(await hirer.page.locator("main").innerText(), /Como foi o turno\?/, "Início do contratante mostra o relato pendente");
    await hirer.page.screenshot({ path: `${captures}/t-01-inicio-relato-pendente-390.png`, fullPage: true });
    await hirer.page.goto(url("/compromissos"), { waitUntil: "networkidle" });
    assert.match(await hirer.page.locator("main").innerText(), /Relatar agora/, "agenda mostra o relato pendente");
    await hirer.page.goto(url(relato), { waitUntil: "networkidle" });
    await hirer.page.screenshot({ path: `${captures}/t-02-relato-contratante-vazio-390.png`, fullPage: true });
    await hirer.page.getByRole("radio", { name: "Faltou sem avisar" }).check();
    assert.equal(await hirer.page.getByText("Chegou no horário?").isVisible(), false, "pontualidade some quando faltou");
    await hirer.page.screenshot({ path: `${captures}/t-03-relato-contratante-faltou-390.png`, fullPage: true });
    await Promise.all([hirer.page.waitForURL(/enviado=1/), hirer.page.getByRole("button", { name: "Enviar relato" }).click()]);
    assert.match(await hirer.page.locator("main").innerText(), /O outro lado ainda não relatou/, "relato cego aguardando o outro lado");
    await hirer.page.screenshot({ path: `${captures}/t-04-relato-enviado-aguardando-390.png`, fullPage: true });

    // 4. Profissional: não vê o relato do contratante antes de enviar o seu.
    const worker = await page(1);
    await worker.page.goto(url(relato), { waitUntil: "networkidle" });
    const blind = await worker.page.locator("main").innerText();
    assert.doesNotMatch(blind, /Faltou sem avisar\n|Relato de Bistrô/, "relato do contratante continua cego");
    await worker.page.getByRole("radio", { name: "Ainda não venceu" }).check();
    await worker.page.locator('input[name="paymentDueDate"]').fill(localDatePlus(10));
    await worker.page.getByRole("group", { name: "A função foi a anunciada?" }).getByRole("radio", { name: "Sim" }).check();
    await worker.page.getByRole("group", { name: "As condições combinadas foram respeitadas?" }).getByRole("radio", { name: "Sim" }).check();
    await worker.page.screenshot({ path: `${captures}/t-05-relato-profissional-390.png`, fullPage: true });
    await Promise.all([worker.page.waitForURL(/enviado=1/), worker.page.getByRole("button", { name: "Enviar relato" }).click()]);
    const revealed = await worker.page.locator("main").innerText();
    assert.match(revealed, /Os dois relatos já estão visíveis/, "segundo envio revela");
    assert.match(revealed, /Faltou sem avisar/, "profissional vê o relato do contratante após revelar");
    await worker.page.screenshot({ path: `${captures}/t-06-revelado-profissional-390.png`, fullPage: true });

    // 5. Profissional contesta a falta.
    await worker.page.getByText("Contestar este relato").click();
    await worker.page.locator('textarea[name="reason"]').fill("Eu estive lá das 18h às 23h; o gerente do turno pode confirmar.");
    await Promise.all([worker.page.waitForURL(/contestado=1/), worker.page.getByRole("button", { name: "Enviar contestação" }).click()]);
    assert.match(await worker.page.locator("main").innerText(), /fora do cálculo/, "contestação registrada");
    await worker.page.screenshot({ path: `${captures}/t-07-contestado-390.png`, fullPage: true });

    // 6. Contratante vê o relato do profissional e a contestação; sem comentário privado alheio.
    await hirer.page.goto(url(relato), { waitUntil: "networkidle" });
    const hirerView = await hirer.page.locator("main").innerText();
    assert.match(hirerView, /Ainda não venceu/, "contratante vê o relato do profissional");
    assert.match(hirerView, /A outra parte contestou este relato/, "contratante vê que foi contestado");
    await hirer.page.screenshot({ path: `${captures}/t-08-revelado-contratante-390.png`, fullPage: true });
    const desktop = await page(0, 1440);
    await desktop.page.goto(url(relato), { waitUntil: "networkidle" });
    await desktop.page.screenshot({ path: `${captures}/t-09-revelado-contratante-1440.png`, fullPage: true });

    // 7. Terceiro recebe 404; contagens: falta contestada fica fora.
    const stranger = await page(2);
    const response = await stranger.page.goto(url(relato), { waitUntil: "networkidle" });
    assert.equal(response?.status(), 404, "terceiro recebe 404");
    const { trustSummaries } = await import("../src/server/trust");
    const summary = (await trustSummaries([workerId, hirerId])).get(workerId)!;
    assert.deepEqual(summary.worker, { confirmed: 1, present: 0, notices: 0, absences: 0 }, "falta contestada sai das contagens");
    const [stored] = await db.select().from(shiftReports).where(eq(shiftReports.authorUserId, hirerId));
    assert.equal(stored?.raterWeight, 0.5, "avaliador sem histórico pesa 0,5");

    for (const view of [hirer, worker, desktop, stranger]) {
      const overflow = await view.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      assert.equal(overflow, false, "sem rolagem horizontal");
      await view.context.close();
    }
    console.log("Recorte T local: janela do relato, relato cego, revelação no segundo envio, contestação, bloqueio de terceiros, peso do avaliador e contagens verificados.");
  } finally {
    await browser.close();
    const commitmentRows = createdVacancyIds.length ? await db.select({ id: commitments.id }).from(commitments).where(inArray(commitments.vacancyId, createdVacancyIds)) : [];
    const commitmentIds = commitmentRows.map((row) => row.id);
    if (commitmentIds.length) {
      const reportRows = await db.select({ id: shiftReports.id }).from(shiftReports).where(inArray(shiftReports.commitmentId, commitmentIds));
      if (reportRows.length) await db.delete(shiftReportContests).where(inArray(shiftReportContests.reportId, reportRows.map((row) => row.id)));
      await db.delete(shiftReports).where(inArray(shiftReports.commitmentId, commitmentIds));
      await db.delete(commitmentEvents).where(inArray(commitmentEvents.commitmentId, commitmentIds));
      await db.delete(commitments).where(inArray(commitments.id, commitmentIds));
    }
    if (createdVacancyIds.length) {
      await db.delete(vacancyInterests).where(inArray(vacancyInterests.vacancyId, createdVacancyIds));
      await db.delete(vacancies).where(inArray(vacancies.id, createdVacancyIds));
    }
    await db.delete(sessions).where(inArray(sessions.sessionToken, tokens));
    await db.delete(availabilityWindows).where(inArray(availabilityWindows.userId, userIds));
    await db.delete(workerFunctions).where(inArray(workerFunctions.userId, userIds));
    await db.delete(establishments).where(eq(establishments.userId, hirerId));
    await db.delete(profiles).where(inArray(profiles.userId, userIds));
    await db.delete(users).where(inArray(users.id, userIds));
    await sql.end();
  }
}

verify().then(() => process.exit(0)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.stack ?? error.message : "Falha na verificação do recorte T.");
  process.exit(1);
});
