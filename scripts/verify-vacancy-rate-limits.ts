import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { dirname, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import postgres from "postgres";

const databaseUrl = "postgres://domain_qa@127.0.0.1:55439/freelimeira_rate_qa";
const origin = "http://127.0.0.1:3189";
const server = resolve(process.argv[2] ?? ".next-release/standalone/server.js");
const sql = postgres(databaseUrl, { max: 1, connect_timeout: 3 });
const ids = Array.from({ length: 3 }, () => `rate-qa-${randomUUID()}`);
const [first, second, owner] = ids as [string, string, string];
const tokens = new Map(ids.map((id) => [id, randomBytes(32).toString("hex")]));

function dates(days: number): string {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  return new Date(Date.parse(`${today}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

function session(id?: string) {
  return id ? { cookie: `authjs.session-token=${tokens.get(id)}` } : undefined;
}

async function get(path: string, id?: string) {
  return fetch(origin + path, { headers: session(id), redirect: "manual" });
}

async function actionFields(path: string, id: string) {
  const page = await get(path, id);
  assert.equal(page.status, 200);
  const html = await page.text();
  const form = [...html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)]
    .find(([tag]) => tag.includes(path === "/vagas/nova" ? 'name="title"' : "Demonstrar interesse"))?.[0];
  assert.ok(form, "formulário da ação existe");
  const fields = [...form.matchAll(/<input[^>]*name="(\$ACTION_[^"]+)"[^>]*>/g)].map(([tag, name]) => {
    const value = tag.match(/\bvalue="([^"]*)"/)?.[1] ?? "";
    return [name, value.replaceAll("&quot;", '"').replaceAll("&#x27;", "'").replaceAll("&amp;", "&")] as const;
  });
  assert.ok(fields.length > 0);
  return fields;
}

async function post(path: string, fields: Awaited<ReturnType<typeof actionFields>>, values: Record<string, string>, id?: string) {
  const body = new FormData();
  for (const [name, value] of fields) body.append(name, value);
  for (const [name, value] of Object.entries(values)) body.set(name, value);
  return fetch(origin + path, { method: "POST", headers: { origin, ...session(id) }, body, redirect: "manual" });
}

const newPath = "/vagas/nova";
const draft = {
  title: "Vaga fictícia para verificação", type: "diaria", functionSlug: "garcom",
  description: "Descrição fictícia do turno de atendimento para teste.",
  workDate: dates(4), startsAt: "18:00", endsAt: "23:00", amount: "180,00", closesOn: dates(3),
};

async function used(id: string, action: string) {
  return (await sql`select used from vacancy_action_limits where user_id=${id} and action=${action}`)[0]?.used;
}

async function endWindow(id: string, action: string, offsetSeconds: number) {
  await sql`update vacancy_action_limits set window_ends_at=statement_timestamp()+(${offsetSeconds}::integer*interval '1 second') where user_id=${id} and action=${action}`;
}

async function countInterests(id: string) {
  return (await sql`select count(*)::int as n from vacancy_interests where worker_user_id=${id}`)[0]?.n;
}

async function countVacancies(id: string) {
  return (await sql`select count(*)::int as n from vacancies where owner_user_id=${id}`)[0]?.n;
}

async function verify() {
  for (const id of ids) {
    await sql`insert into users (id, name, worker, hirer) values (${id}, 'Conta fictícia', true, true)`;
    await sql`insert into profiles (user_id, display_name, city, neighborhood) values (${id}, 'Conta fictícia', 'Limeira', 'Centro')`;
    await sql`insert into establishments (user_id, name, city, neighborhood) values (${id}, 'Estabelecimento fictício', 'Limeira', 'Centro')`;
    await sql`insert into worker_functions (user_id, function_slug, level) values (${id}, 'garcom', 'experiente')`;
    await sql`insert into availability_windows (user_id, weekday, starts_at, ends_at) values (${id}, 5, '18:00', '23:00')`;
    const expires = new Date(Date.now() + 3_600_000).toISOString();
    await sql`insert into sessions ("sessionToken", "userId", expires) values (${tokens.get(id)!}, ${id}, ${expires}::timestamp)`;
  }
  const source = [];
  for (let index = 0; index < 5; index += 1) {
    const [row] = await sql`insert into vacancies (owner_user_id,type,title,function_slug,description,establishment_name,city,neighborhood,work_date,starts_at,ends_at,amount_cents,closes_at)
      values (${owner}, 'diaria', 'Diária fictícia', 'garcom', 'Descrição somente de teste.', 'Estabelecimento fictício', 'Limeira', 'Centro', ${draft.workDate}, '18:00', '23:00', 18000, now()+interval '1 day') returning id`;
    source.push(row!.id as string);
  }
  const listing = await get("/vagas?function=garcom");
  assert.match(await listing.text(), /Diária fictícia/);
  const publications = await actionFields(newPath, first);
  const interests = await Promise.all(source.map(async (id) => ({
    id, path: `/vagas/${id}`, fields: await actionFields(`/vagas/${id}`, first),
  })));
  const interest = (index: number, id?: string) => {
    const entry = interests[index]!;
    return post(entry.path, entry.fields, { vacancyId: entry.id }, id);
  };
  const publication = (id: string, title = draft.title) => post(newPath, publications, { ...draft, title }, id);
  const location = (response: Response) => response.headers.get("location");
  const refused = async (response: Response, expected: RegExp) => {
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, expected);
    assert.match(html, /Vaga fictícia para verificação/);
  };

  assert.equal(location(await interest(0)), "/entrar");
  assert.equal(await used(first, "express_interest"), undefined);
  const parallelPublish = await Promise.all(Array.from({ length: 5 }, (_, index) => publication(first, `Diária sintética paralela ${index}`)));
  assert.equal(parallelPublish.filter((result) => result.status === 303 && location(result) === "/vagas?publicada=1").length, 2);
  const blockedPublications = parallelPublish.filter((item) => item.status !== 303);
  assert.equal(blockedPublications.length, 3);
  for (const result of blockedPublications) {
    assert.equal(result.status, 200);
    assert.match(await result.text(), /limite temporário de publicações[\s\S]*Diária sintética paralela/);
  }
  assert.equal(await countVacancies(first), 2);
  assert.equal(await used(first, "publish_vacancy"), 2);
  assert.equal(await used(first, "express_interest"), undefined);
  assert.equal(location(await publication(second)), "/vagas?publicada=1");
  assert.equal(await used(second, "publish_vacancy"), 1);

  const parallelInterest = await Promise.all([0, 1, 2, 3, 4].map((index) => interest(index, first)));
  const admitted = parallelInterest.flatMap((response, index) => location(response)?.endsWith("?interesse=enviado") ? [index] : []);
  const denied = parallelInterest.flatMap((response, index) => location(response)?.endsWith("?erro=limite-interesse") ? [index] : []);
  assert.equal(admitted.length, 3);
  assert.equal(denied.length, 2);
  assert.equal(await countInterests(first), 3);
  assert.equal(await used(first, "express_interest"), 3);
  assert.equal(await used(first, "publish_vacancy"), 2);
  assert.match(await (await get(location(parallelInterest[denied[0]!]!)!, first)).text(), /limite temporário de interesses/);
  assert.match(location(await interest(admitted[0]!, first)) ?? "", /interesse=enviado$/);
  assert.equal(await used(first, "express_interest"), 3, "duplicata ativa não consome");
  assert.match(location(await interest(denied[0]!, second)) ?? "", /interesse=enviado$/);
  assert.equal(await used(second, "express_interest"), 1);

  await endWindow(first, "publish_vacancy", 30);
  await refused(await publication(first), /limite temporário de publicações/);
  await endWindow(first, "publish_vacancy", 0);
  assert.equal(location(await publication(first)), "/vagas?publicada=1");
  assert.equal(await used(first, "publish_vacancy"), 1);

  await endWindow(first, "express_interest", 30);
  assert.match(location(await interest(denied[0]!, first)) ?? "", /limite-interesse$/);
  await endWindow(first, "express_interest", 0);
  assert.match(location(await interest(denied[0]!, first)) ?? "", /interesse=enviado$/);
  assert.equal(await used(first, "express_interest"), 1);
  const reactivation = interests[denied[0]!]!;
  const detail = await get(reactivation.path, first);
  const withdrawForm = [...(await detail.text()).matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)]
    .find(([tag]) => tag.includes("Retirar interesse"))?.[0];
  const withdrawAction = withdrawForm?.match(/name="(\$ACTION_ID_[^"]+)"/)?.[1];
  assert.ok(withdrawAction);
  const withdrawn = await post(reactivation.path, [[withdrawAction, ""]], { vacancyId: reactivation.id }, first);
  assert.match(location(withdrawn) ?? "", /interesse=retirado$/);
  assert.equal(await used(first, "express_interest"), 1);
  assert.match(location(await interest(denied[0]!, first)) ?? "", /interesse=enviado$/);
  assert.equal(await used(first, "express_interest"), 2);

  await sql`alter table vacancy_action_limits rename to vacancy_action_limits_qa_unavailable`;
  try {
    await refused(await publication(second), /Não foi possível publicar agora/);
    const unavailable = location(await interest(denied[1]!, second));
    assert.match(unavailable ?? "", /interesse-indisponivel$/);
    assert.match(await (await get(unavailable!, second)).text(), /Não foi possível registrar seu interesse agora/);
    assert.equal(await countVacancies(second), 1);
    assert.equal(await countInterests(second), 1);
  } finally {
    await sql`alter table vacancy_action_limits_qa_unavailable rename to vacancy_action_limits`;
  }
  assert.equal(await used(second, "publish_vacancy"), 1);
  assert.equal(await used(second, "express_interest"), 1);
  await sql`alter table vacancies add constraint rate_qa_reject_insert check (title <> 'Bloqueio de gravação QA')`;
  try {
    const response = await publication(second, "Bloqueio de gravação QA");
    assert.equal(response.status, 200);
    assert.match(await response.text(), /Não foi possível publicar agora/);
    assert.equal(await used(second, "publish_vacancy"), 1, "falha após reservar a cota faz rollback");
    assert.equal(await countVacancies(second), 1);
  } finally {
    await sql`alter table vacancies drop constraint rate_qa_reject_insert`;
  }
  await sql`alter table internal_notifications add constraint rate_qa_reject_notification check (kind <> 'candidatura_recebida') not valid`;
  try {
    assert.match(location(await interest(denied[1]!, second)) ?? "", /interesse-indisponivel$/);
    assert.equal(await countInterests(second), 1, "falha do aviso reverte interesse");
    assert.equal(await used(second, "express_interest"), 1, "falha do aviso reverte a cota");
  } finally {
    await sql`alter table internal_notifications drop constraint rate_qa_reject_notification`;
  }
  assert.equal(location(await publication(second)), "/vagas?publicada=1");
  assert.match(location(await interest(denied[1]!, second)) ?? "", /interesse=enviado$/);

  console.log("HTTP passou: autenticação, limites independentes, contas distintas, concorrência, duplicata, borda/reset, mensagens, falha do armazenamento e rollback de vaga/interesse/aviso.");
}

const child = spawn(process.execPath, [server], {
  cwd: dirname(server),
  env: {
    ...Object.fromEntries(["PATH", "SystemRoot", "WINDIR", "TEMP", "TMP"].flatMap((name) => process.env[name] ? [[name, process.env[name]]] : [])),
    NODE_ENV: "production", HOSTNAME: "127.0.0.1", PORT: "3189",
    AUTH_URL: origin, AUTH_SECRET: "synthetic-rate-qa-only", AUTH_GOOGLE_ID: "", AUTH_GOOGLE_SECRET: "",
    DATABASE_URL: databaseUrl, DEMO_MODE: "false", PUBLIC_SITE_URL: "", WEB_PUSH_ENABLED: "false",
    VACANCY_PUBLISH_RATE_LIMIT: "2", VACANCY_PUBLISH_WINDOW_SECONDS: "120",
    VACANCY_INTEREST_RATE_LIMIT: "3", VACANCY_INTEREST_WINDOW_SECONDS: "120",
  },
  stdio: ["ignore", "pipe", "pipe"], windowsHide: true,
});
const closed = once(child, "close");
let output = "";
child.stdout.on("data", (chunk) => { output += chunk; });
child.stderr.on("data", (chunk) => { output += chunk; });

try {
  for (let attempt = 0; !output.includes("Ready in"); attempt += 1) {
    assert.ok(attempt < 200 && child.exitCode === null, "standalone isolado deve iniciar");
    await delay(100);
  }
  assert.equal((await get("/api/health")).status, 200);
  await verify();
  assert.ok(ids.every((id) => !output.includes(id)), "contas sintéticas ausentes dos logs");
} finally {
  child.kill();
  await closed;
  try {
    await sql`delete from users where id in ${sql(ids)}`;
  } finally {
    await sql.end();
  }
}
