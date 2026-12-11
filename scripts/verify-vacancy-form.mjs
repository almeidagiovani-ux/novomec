import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { loadEnvFile } from "node:process";
import postgres from "postgres";

loadEnvFile(".env.local");

const origin = process.argv[2] ?? "http://127.0.0.1:3000";
const appUrl = new URL(origin);
const databaseUrl = new URL(process.env.DATABASE_URL ?? "");
assert.ok(["127.0.0.1", "localhost"].includes(appUrl.hostname), "test app must use loopback");
assert.equal(databaseUrl.hostname, "127.0.0.1", "test database must use local Postgres");
assert.equal(databaseUrl.pathname, "/novomec_demo", "test database must be novomec_demo");
assert.equal(process.env.DEMO_MODE, "true", "demo mode must be enabled only for this local test");

const sql = postgres(databaseUrl.href, { max: 1 });
let cookie = "";
let fixtureTitle = "";

function decodeHtml(value) {
  return value.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

async function formDataFromPage() {
  const response = await fetch(`${origin}/vagas/nova`, { headers: { cookie } });
  assert.equal(response.status, 200, "contractor must be able to open the vacancy form");
  const html = await response.text();
  const form = new FormData();
  for (const match of html.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
    const tag = match[0];
    const name = tag.match(/\bname="([^"]*)"/)?.[1];
    const value = tag.match(/\bvalue="([^"]*)"/)?.[1] ?? "";
    if (name) form.append(decodeHtml(name), decodeHtml(value));
  }
  assert.ok([...form.keys()].some((name) => name.startsWith("$ACTION_")), "Next server-action fields should be present");
  return form;
}

async function submit(form) {
  return fetch(`${origin}/vagas/nova`, {
    method: "POST",
    headers: { cookie, origin, accept: "text/html" },
    body: form,
    redirect: "manual",
  });
}

async function revokeSession() {
  const csrf = await fetch(`${origin}/api/auth/csrf`, { headers: { cookie } });
  assert.equal(csrf.status, 200, "auth CSRF endpoint should respond before sign-out");
  const { csrfToken } = await csrf.json();
  const csrfCookies = csrf.headers.getSetCookie().map((value) => value.split(";", 1)[0]);
  const signedOut = await fetch(`${origin}/api/auth/signout`, {
    method: "POST",
    headers: {
      cookie: [cookie, ...csrfCookies].filter(Boolean).join("; "),
      "content-type": "application/x-www-form-urlencoded",
      origin,
    },
    body: new URLSearchParams({ csrfToken }),
    redirect: "manual",
  });
  assert.ok([200, 302, 303].includes(signedOut.status), "demo session should be revoked cleanly");
  const account = await fetch(`${origin}/conta`, { headers: { cookie }, redirect: "manual" });
  assert.equal(account.status, 307, "revoked session must no longer access the account");
}

try {
  const login = await fetch(`${origin}/api/demo`, {
    method: "POST",
    headers: { origin },
    body: new URLSearchParams({ profile: "demo-contratante" }),
    redirect: "manual",
  });
  assert.equal(login.status, 303, "local demo contractor sign-in should succeed");
  cookie = login.headers.getSetCookie().find((value) => value.startsWith("authjs.session-token="))?.split(";", 1)[0] ?? "";
  assert.ok(cookie, "local demo session cookie should be created");
  const account = await fetch(`${origin}/conta`, { headers: { cookie } });
  assert.equal(account.status, 200);
  const accountHtml = await account.text();
  assert.ok(accountHtml.includes('href="/vagas/nova"'), "contractor account should link directly to publish a vacancy");
  assert.ok(accountHtml.includes('href="/vagas/minhas"'), "contractor account should link directly to manage vacancies");

  const localToday = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const [year, month, day] = localToday.split("-").map(Number);
  const nextFriday = new Date(Date.UTC(year, month - 1, day, 12));
  const daysUntilFriday = (5 - nextFriday.getUTCDay() + 7) % 7 || 7;
  nextFriday.setUTCDate(nextFriday.getUTCDate() + daysUntilFriday);
  const futureDate = nextFriday.toISOString().slice(0, 10);
  const invalidForm = await formDataFromPage();
  for (const [name, value] of Object.entries({
    title: "X",
    type: "diaria",
    functionSlug: "garcom",
    description: "Descrição fictícia válida para testar o retorno recuperável do formulário.",
    workDate: futureDate,
    startsAt: "18:00",
    endsAt: "23:00",
    amount: "180,00",
    closesOn: futureDate,
  })) invalidForm.set(name, value);
  const invalidResponse = await submit(invalidForm);
  assert.equal(invalidResponse.status, 200, "invalid input should return the form, not a server error");
  const invalidHtml = await invalidResponse.text();
  assert.match(invalidHtml, /Use um título entre 4 e 100 caracteres\./, "the field error should be shown");
  assert.match(invalidHtml, /aria-invalid="true"[^>]*aria-describedby="title-error"|aria-describedby="title-error"[^>]*aria-invalid="true"/, "the error must be programmatically linked to the title field");
  assert.match(invalidHtml, /value="X"/, "the draft should survive the validation response");
  assert.equal((await sql`select count(*)::int as count from vacancies where owner_user_id = 'demo-contratante' and title = 'X'`)[0].count, 0, "invalid submission must not persist");

  fixtureTitle = `QA fictícia Garçom · HTTP · ${randomUUID().slice(0, 8)}`;
  const validForm = await formDataFromPage();
  for (const [name, value] of Object.entries({
    title: fixtureTitle,
    type: "diaria",
    functionSlug: "garcom",
    description: "Vaga fictícia para validar a publicação ponta a ponta no ambiente local.",
    workDate: futureDate,
    startsAt: "18:00",
    endsAt: "23:00",
    amount: "180,00",
    closesOn: futureDate,
  })) validForm.set(name, value);
  const published = await submit(validForm);
  assert.equal(published.status, 303, "valid form should redirect after the server action saves");
  assert.equal(published.headers.get("location"), "/vagas?publicada=1", "success should return to the vacancy list");
  const list = await fetch(`${origin}/vagas?publicada=1`, { headers: { cookie } });
  assert.equal(list.status, 200);
  const listHtml = await list.text();
  assert.match(listHtml, /Vaga publicada\./, "the list should confirm success accessibly");
  assert.ok(listHtml.includes(fixtureTitle), "the published vacancy should appear in the list");
  const records = await sql`select id, status from vacancies where owner_user_id = 'demo-contratante' and title = ${fixtureTitle}`;
  assert.equal(records.length, 1, "the successful server action must persist exactly one vacancy");
  const record = records[0];
  assert.equal(record.status, "aberta");

  const management = await fetch(`${origin}/vagas/minhas`, { headers: { cookie } });
  assert.equal(management.status, 200);
  const managementHtml = await management.text();
  const closeForm = [...managementHtml.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)]
    .map((match) => match[0])
    .find((form) => form.includes(`value="${record.id}"`));
  assert.ok(closeForm, "owner must have a cancellation action for their vacancy");
  const closeData = new FormData();
  for (const match of closeForm.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
    const tag = match[0];
    const name = tag.match(/\bname="([^"]*)"/)?.[1];
    const value = tag.match(/\bvalue="([^"]*)"/)?.[1] ?? "";
    if (name) closeData.append(decodeHtml(name), decodeHtml(value));
  }
  const cancelled = await fetch(`${origin}/vagas/minhas`, {
    method: "POST",
    headers: { cookie, origin, accept: "text/html" },
    body: closeData,
    redirect: "manual",
  });
  assert.equal(cancelled.status, 303, "owner should be able to cancel their vacancy");
  assert.equal(cancelled.headers.get("location"), "/vagas?cancelada=1");
  const cancelledPage = await fetch(`${origin}/vagas?cancelada=1`, { headers: { cookie } });
  const cancelledHtml = await cancelledPage.text();
  assert.match(cancelledHtml, /Vaga cancelada e retirada da lista aberta\./, "cancellation should be confirmed accessibly");
  assert.equal(cancelledHtml.includes(fixtureTitle), false, "cancelled vacancy must be removed from the open list");
  const [closedRecord] = await sql`select status from vacancies where id = ${record.id} and owner_user_id = 'demo-contratante'`;
  assert.equal(closedRecord?.status, "cancelada", "cancellation should update the persisted state");

  console.log("Vacancy HTTP regression passed: contractor navigation, linked validation error, draft preservation, server-action persistence, success confirmation, and owner cancellation.");
} finally {
  try {
    if (fixtureTitle) await sql`delete from vacancies where owner_user_id = 'demo-contratante' and title = ${fixtureTitle}`;
    if (cookie) await revokeSession();
  } finally {
    await sql.end();
  }
}
