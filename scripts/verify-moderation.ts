import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { connect } from "../src/db/client";
import {
  commitments, conversationMessages, conversations, moderationActions, moderationNotices,
  availabilityWindows, establishments, profiles, sessions, shiftReportContests, shiftReports, users, vacancies, vacancyInterests, workerFunctions,
} from "../src/db/schema";
import { contestReport, getReportContext, submitReport, trustSummaries } from "../src/server/trust";
import { staticPixPayload, readPixConfig } from "../src/domain/pix";
import { TERMS_VERSION } from "../src/domain/legal";

const url = new URL(process.env.DATABASE_URL ?? "");
assert.equal(url.hostname, "127.0.0.1", "use only a disposable PostgreSQL cluster on loopback");
assert.match(url.pathname, /^\/novomec_moderation_(qa|retest)$/);
assert.equal(url.port, "55488");
assert.equal(url.username, "moderation_qa");
const origin = "http://127.0.0.1:3197";
const pixFixture = "123e4567-e89b-12d3-a456-426614174000";
const server = resolve(process.argv[2] ?? "");
const tokens = Object.fromEntries(["hirer", "worker", "admin", "nonAdmin"].map((role) => [role, randomUUID()]));
const names = Object.fromEntries(Object.keys(tokens).map((role) => [role, `QA fictício ${role}`]));
const ids = Object.fromEntries(Object.keys(tokens).map((role) => [role, randomUUID()]));
const email = (role: string) => `${role.toLowerCase()}@example.invalid`;
const request = (path: string, role?: string, more: RequestInit = {}) => fetch(`${origin}${path}`, {
  redirect: "manual", ...more,
  headers: { ...(role ? { cookie: `authjs.session-token=${tokens[role]}` } : {}), ...more.headers },
});

function serverAction(html: string, marker: string) {
  const form = [...html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)].find(([value]) => value.includes(`name="${marker}"`))?.[0];
  assert.ok(form, `formulário ${marker} disponível`);
  const data = new FormData();
  for (const [input] of form.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
    const name = input.match(/\bname="([^"]*)"/)?.[1];
    const value = input.match(/\bvalue="([^"]*)"/)?.[1] ?? "";
    if (name) data.set(name, value.replaceAll("&amp;", "&").replaceAll("&quot;", '"'));
  }
  assert.ok([...data.keys()].some((name) => name.startsWith("$ACTION_")));
  return data;
}

const { db, sql } = connect(url.href);
let child: ReturnType<typeof spawn> | undefined;
let stopped: Promise<unknown> | undefined;

try {
  // Never reuse a database with existing accounts. The launcher owns this whole cluster.
  assert.equal((await db.select({ id: users.id }).from(users).limit(1)).length, 0);
  assert.notEqual((await request("/api/health").catch(() => null))?.status, 200);
  process.env.ADMIN_EMAILS = ["admin", "hirer", "nonAdmin"].map(email).join(",");
  const yesterday = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
  const now = new Date();
  await db.insert(users).values(Object.keys(tokens).map((role) => ({
    id: ids[role]!, name: names[role], email: email(role), worker: role !== "hirer",
    hirer: role === "hirer", admin: role === "admin" || role === "hirer",
  })));
  await db.insert(profiles).values(Object.keys(tokens).map((role) => ({
    userId: ids[role]!, displayName: names[role], city: "Limeira", neighborhood: "Centro",
  })));
  await db.insert(workerFunctions).values({ userId: ids.worker!, functionSlug: "garcom", level: "experiente", active: true });
  await db.insert(availabilityWindows).values({ userId: ids.worker!, weekday: 5, startsAt: "18:00", endsAt: "23:00" });
  await db.insert(establishments).values({
    userId: ids.hirer!, name: "Bistrô fictício", city: "Limeira", neighborhood: "Centro",
    postalCode: "00000000", street: "Rua fictícia", streetNumber: "10", state: "SP",
  });
  await db.insert(sessions).values(Object.keys(tokens).map((role) => ({
    userId: ids[role]!, sessionToken: tokens[role]!, expires: new Date(now.getTime() + 3_600_000),
  })));
  const [vacancy] = await db.insert(vacancies).values({
    ownerUserId: ids.hirer!, functionSlug: "garcom", type: "diaria", workDate: yesterday,
    title: "Vaga de teste fictícia", description: "Descrição sintética para verificação local.", establishmentName: "Bistrô fictício",
    city: "Limeira", neighborhood: "Centro", startsAt: "17:00", endsAt: "22:00", amountCents: 18000, closesAt: now,
    status: "fechada_com_alguem",
  }).returning({ id: vacancies.id });
  const [interest] = await db.insert(vacancyInterests).values({
    vacancyId: vacancy!.id, workerUserId: ids.worker!, status: "selecionado",
  }).returning({ id: vacancyInterests.id });
  const [shift] = await db.insert(commitments).values({
    vacancyId: vacancy!.id, interestId: interest!.id, hirerUserId: ids.hirer!, workerUserId: ids.worker!,
    status: "confirmado", establishmentName: "Bistrô fictício", workerDisplayName: names.worker!,
    type: "diaria", functionSlug: "garcom", functionName: "Garçom", workDate: yesterday,
    startsAt: "17:00", endsAt: "22:00", workplaceLabel: "Centro", amountCents: 18000, confirmedAt: new Date(now.getTime() - 4 * 86_400_000),
  }).returning({ id: commitments.id });
  const [conversation] = await db.insert(conversations).values({
    interestId: interest!.id, hirerUserId: ids.hirer!, workerUserId: ids.worker!, requestedByUserId: ids.hirer!,
  }).returning({ id: conversations.id });
  await db.insert(conversationMessages).values([
    { conversationId: conversation!.id, senderUserId: ids.worker!, body: "MENSAGEM FICTÍCIA ENVIADA" },
    { conversationId: conversation!.id, senderUserId: ids.hirer!, body: "MENSAGEM FICTÍCIA RECEBIDA" },
  ]);

  const commitmentId = shift!.id;
  assert.equal((await submitReport(ids.hirer!, commitmentId, { attendance: "faltou", privateComment: "COMENTÁRIO PRIVADO FICTÍCIO" })).ok, true);
  assert.equal((await getReportContext(ids.worker!, commitmentId))?.theirs, null);
  assert.equal((await submitReport(ids.worker!, commitmentId, { payment: "sim", functionAsAnnounced: "sim", conditionsRespected: "sim" })).ok, true);
  assert.equal((await getReportContext(ids.worker!, commitmentId))?.theirs?.attendance, "faltou");
  assert.equal((await trustSummaries([ids.worker!])).get(ids.worker!)?.worker.absences, 1);
  assert.equal((await contestReport(ids.worker!, commitmentId, "Motivo fictício da contestação.")).ok, true);
  assert.equal((await trustSummaries([ids.worker!])).get(ids.worker!)?.worker.absences, 0);

  child = spawn(process.execPath, [server], {
    cwd: resolve(server, ".."),
    env: {
      ...Object.fromEntries(["PATH", "SystemRoot", "WINDIR", "TEMP", "TMP"].map((key) => [key, process.env[key]])),
      DATABASE_URL: url.href, ADMIN_EMAILS: process.env.ADMIN_EMAILS,
      AUTH_SECRET: "synthetic-moderation-qa-only", AUTH_URL: origin, NODE_ENV: "production",
      HOSTNAME: "127.0.0.1", PORT: "3197", NEXT_TELEMETRY_DISABLED: "1", PIX_KEY: pixFixture,
      PRIVACY_CONTACT_EMAIL: "privacy@example.invalid", LEGAL_DOCUMENTS_VERSION: TERMS_VERSION,
    },
    windowsHide: true, stdio: ["ignore", "ignore", "pipe"],
  });
  stopped = once(child, "close");
  let serverError = "";
  child.stderr?.on("data", (chunk) => { serverError = (serverError + String(chunk)).slice(-1500); });
  for (let attempt = 0; ; attempt += 1) {
    if ((await request("/api/health").catch(() => null))?.status === 200) break;
    assert.ok(attempt < 100 && child.exitCode === null, "o servidor HTTP isolado não iniciou");
    await delay(150);
  }
  assert.equal((await request("/admin")).status, 307);
  assert.equal((await request("/admin", "nonAdmin")).status, 404);
  const adminPage = await request("/admin", "admin");
  assert.equal(adminPage.status, 200);
  const adminHtml = await adminPage.text();
  assert.match(adminHtml, /Motivo fictício da contestação/);
  assert.match(adminHtml, /Relato da outra parte/);
  assert.match(adminHtml, /Pagamento como combinado/);
  assert.doesNotMatch(adminHtml, /COMENTÁRIO PRIVADO FICTÍCIO|MENSAGEM FICTÍCIA/);
  const involvedHtml = await (await request("/admin", "hirer")).text();
  assert.match(involvedHtml, /Outra pessoa da moderação deve decidir/);
  assert.doesNotMatch(involvedHtml, /Motivo fictício da contestação|name="contestId"/);
  const decide = (role: string, reason: string) => {
    const form = serverAction(adminHtml, "contestId");
    form.set("decision", "removido");
    form.set("reason", reason);
    return request("/admin", role, { method: "POST", body: form, headers: { origin, accept: "text/html" } });
  };
  const invalid = await decide("admin", "curta");
  assert.match(invalid.headers.get("location") ?? "", /resultado=invalido$/);
  const involved = await decide("hirer", "Motivo fictício para decidir.");
  assert.match(involved.headers.get("location") ?? "", /resultado=involved$/);
  const results = await Promise.all([decide("admin", "Relato retirado após revisão."), decide("admin", "Reenvio da decisão fictícia.")]);
  assert.deepEqual(results.map((result) => new URL(result.headers.get("location")!, origin).searchParams.get("resultado")).sort(), ["saved", "unavailable"]);
  assert.equal((await db.select().from(moderationActions)).length, 1);
  assert.equal((await db.select().from(moderationNotices)).length, 2);
  assert.equal((await db.select().from(shiftReportContests))[0]?.status, "removido");
  assert.equal((await db.select().from(shiftReports)).length, 2);
  assert.equal((await trustSummaries([ids.worker!])).get(ids.worker!)?.worker.absences, 0);
  for (const role of ["hirer", "worker"]) {
    const inbox = await request("/avisos", role);
    assert.equal(inbox.status, 200, serverError);
    assert.match(await inbox.text(), /Decisão sobre a contestação/);
  }
  assert.doesNotMatch(await (await request("/avisos", "nonAdmin")).text(), /Decisão sobre a contestação/);

  assert.equal((await request("/api/conta/dados")).status, 401);
  const backup = await request("/api/conta/dados?userId=" + ids.hirer, "worker");
  assert.equal(backup.status, 200);
  assert.match(backup.headers.get("cache-control") ?? "", /no-store/);
  assert.match(backup.headers.get("content-disposition") ?? "", /attachment/);
  const exported = await backup.text();
  assert.match(exported, /MENSAGEM FICTÍCIA ENVIADA/);
  assert.doesNotMatch(exported, /MENSAGEM FICTÍCIA RECEBIDA|COMENTÁRIO PRIVADO FICTÍCIO|sessionToken|providerAccountId/);
  assert.equal(JSON.parse(exported).account.email, email("worker"));
  const pix = await request("/apoie");
  assert.equal(pix.status, 200);
  const pixHtml = await pix.text();
  assert.match(pixHtml, /QR Code do Pix de apoio/);
  assert.ok(pixHtml.includes(staticPixPayload(readPixConfig({ PIX_KEY: pixFixture })!)));
  for (const role of ["worker", "hirer"]) {
    for (const [accountPath, source, backLabel] of [["/conta", "inicio", "Voltar à minha conta"], ["/conta/perfil", "perfil", "Voltar ao perfil"]]) {
      const account = await request(accountPath!, role);
      assert.equal(account.status, 200, serverError);
      const html = await account.text();
      assert.match(html, /Apoiar via Pix/);
      const href = `/apoie?voltar=${source}`;
      assert.ok(html.includes(`href="${href}"`));
      const support = await request(href, role);
      assert.equal(support.status, 200);
      const supportHtml = await support.text();
      assert.ok(supportHtml.includes(`href="${accountPath}">${backLabel}</a>`));
      assert.match(supportHtml, /QR Code do Pix de apoio/);
    }
  }
  for (const [path, title] of [["/privacidade", "Política de privacidade"], ["/termos", "Termos de uso"]]) {
    const draft = await request(path!);
    assert.equal(draft.status, 200);
    const html = await draft.text();
    assert.ok(html.includes(`<h1>${title}</h1>`));
    assert.ok(html.includes(TERMS_VERSION));
    assert.match(html, /noindex/);
  }
  const reportUrl = `/denunciar?tipo=conversa&id=${conversation!.id}`;
  const reportPage = await request(reportUrl, "worker");
  assert.equal(reportPage.status, 200);
  const reportHtml = await reportPage.text();
  async function reportAs(role: string, attach: boolean) {
    const form = serverAction(reportHtml, "kind");
    form.set("reason", "outro");
    form.set("details", "Denúncia fictícia para QA.");
    if (attach) form.set("attach", "on");
    return request("/denunciar", role, { method: "POST", body: form, headers: { origin, accept: "text/html" } });
  }
  assert.match((await reportAs("nonAdmin", true)).headers.get("location") ?? "", /estado=indisponivel$/);
  assert.match((await reportAs("worker", false)).headers.get("location") ?? "", /estado=enviado$/);
  assert.match((await reportAs("worker", true)).headers.get("location") ?? "", /estado=indisponivel$/);
  const withAbuse = await (await request("/admin", "admin")).text();
  assert.match(withAbuse, /Denúncia fictícia para QA/);
  assert.doesNotMatch(withAbuse, /MENSAGEM FICTÍCIA/);
  const abuseDecision = serverAction(withAbuse, "reportId");
  abuseDecision.set("decision", "apply");
  abuseDecision.set("reason", "Encerramento em teste isolado.");
  const reviewed = await request("/admin", "admin", { method: "POST", body: abuseDecision, headers: { origin, accept: "text/html" } });
  assert.match(reviewed.headers.get("location") ?? "", /resultado=saved/);
  assert.equal((await db.select().from(conversations))[0]?.status, "encerrada");
  assert.match(await (await request("/avisos", "worker")).text(), /Decisão da moderação/);

  const deletePage = await request("/conta/excluir", "worker");
  assert.equal(deletePage.status, 200, serverError);
  const deleteHtml = await deletePage.text();
  const deleteForm = serverAction(deleteHtml, "confirm");
  deleteForm.set("confirm", "EXCLUIR");
  const deleted = await request("/conta/excluir", "worker", { method: "POST", body: deleteForm, headers: { origin, accept: "text/html" } });
  assert.match(deleted.headers.get("location") ?? "", /conta=excluida/);
  assert.equal((await request("/api/conta/dados", "worker")).status, 401);
  const otherHistory = await (await request(`/conversas/${conversation!.id}`, "hirer")).text();
  assert.match(otherHistory, /Conta excluída/);
  assert.doesNotMatch(otherHistory, /MENSAGEM FICTÍCIA ENVIADA/);
  assert.match(otherHistory, /MENSAGEM FICTÍCIA RECEBIDA/);
  console.log("HTTP e PostgreSQL aprovados: relatos cegos, contestação, decisões, denúncia, exclusão com histórico, exportação, Pix fictício e documentos versionados.");
} finally {
  child?.kill();
  await stopped;
  await sql.end();
}
