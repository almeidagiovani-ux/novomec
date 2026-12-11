import assert from "node:assert/strict";
import { mkdtemp, mkdir, copyFile, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { profileFunctions } from "../src/domain/profile-functions";

const base = new URL(process.env.CATALOG_TEST_ORIGIN ?? "");
assert.equal(base.hostname, "127.0.0.1");
assert.equal(base.port, "55439");
assert.equal(base.pathname, "/postgres");
assert.equal(base.username, "catalog_test");
const prefix = `catalog_verify_${process.pid}`;
const freshName = `${prefix}_fresh`;
const oldName = `${prefix}_upgrade`;
const admin = postgres(base.href, { max: 1 });
const temp = await mkdtemp(join(tmpdir(), "freelimeira-catalog-migrations-"));
let fresh: ReturnType<typeof postgres> | undefined;
let old: ReturnType<typeof postgres> | undefined;
try {
  const journal = JSON.parse(await readFile("drizzle/meta/_journal.json", "utf8"));
  journal.entries = journal.entries.filter((item: { idx: number }) => item.idx <= 15);
  await mkdir(join(temp, "meta"));
  await writeFile(join(temp, "meta", "_journal.json"), JSON.stringify(journal));
  for (const item of journal.entries) await copyFile(`drizzle/${item.tag}.sql`, join(temp, `${item.tag}.sql`));
  await admin.unsafe(`CREATE DATABASE ${freshName}`);
  await admin.unsafe(`CREATE DATABASE ${oldName}`);
  const freshUrl = new URL(base); freshUrl.pathname = `/${freshName}`;
  const oldUrl = new URL(base); oldUrl.pathname = `/${oldName}`;
  fresh = postgres(freshUrl.href, { max: 1 });
  old = postgres(oldUrl.href, { max: 1 });
  await migrate(drizzle(fresh), { migrationsFolder: "drizzle" });
  const rows = await fresh`select slug, name, sort_order, active from function_catalog order by sort_order`;
  assert.deepEqual(rows.map(({ slug, name, sort_order, active }) => ({ slug, name, sortOrder: sort_order, active })),
    profileFunctions.map(({ slug, name, sortOrder }) => ({ slug, name, sortOrder, active: true })));
  const beforeFixtures = await fresh`select (select count(*)::int from users) as users, (select count(*)::int from profiles) as profiles, (select count(*)::int from vacancies) as vacancies`;
  assert.deepEqual({ ...beforeFixtures[0] }, { users: 0, profiles: 0, vacancies: 0 });
  await fresh.unsafe(await readFile("drizzle/0016_function_catalog.sql", "utf8"));
  assert.equal((await fresh`select count(*)::int as n from function_catalog`)[0]?.n, 33);

  await migrate(drizzle(old), { migrationsFolder: temp });
  await old`insert into function_catalog (slug,name,active,sort_order) values ('cumim','Nome anterior',false,999), ('barman-antigo','Barman',true,901), ('funcao-extra','Função extra',true,902)`;
  await migrate(drizzle(old), { migrationsFolder: "drizzle" });
  await old.unsafe(await readFile("drizzle/0016_function_catalog.sql", "utf8"));
  const preserved = await old`select slug,name,active,sort_order from function_catalog where slug in ('cumim','barman-antigo','funcao-extra') order by slug`;
  assert.deepEqual(preserved.map(({ slug, name, active, sort_order }) => ({ slug, name, active, sort_order })), [
    { slug: "barman-antigo", name: "Barman", active: true, sort_order: 901 },
    { slug: "cumim", name: "Nome anterior", active: false, sort_order: 999 },
    { slug: "funcao-extra", name: "Função extra", active: true, sort_order: 902 },
  ]);
  assert.equal((await old`select count(*)::int as n from function_catalog where slug='barman'`)[0]?.n, 0, "name conflict is preserved rather than overwritten");
  assert.equal((await old`select count(*)::int as n from function_catalog`)[0]?.n, 34);

  process.env.DATABASE_URL = freshUrl.href;
  await fresh`insert into users (id,name,worker,hirer) values ('catalog-worker','Pessoa fictícia',true,false),('catalog-owner','Contratante fictício',false,true)`;
  await fresh`insert into establishments (user_id,name,city,neighborhood) values ('catalog-owner','Estabelecimento fictício','Limeira','Centro')`;
  const { readProfileForUser } = await import("../src/server/profile");
  const { getActiveVacancyFunctions, createVacancyForUser } = await import("../src/server/vacancies");
  const profile = await readProfileForUser("catalog-worker");
  assert.equal(profile?.functions.length, 33);
  assert.ok(profile?.functions.some((item) => item.slug === "cumim" && item.name === "Cumim"));
  const options = await getActiveVacancyFunctions();
  assert.equal(options.length, 33);
  assert.ok(options.some((item) => item.slug === "garcom"));
  const vacancy = await createVacancyForUser("catalog-owner", {
    title: "Vaga fictícia para garçom", type: "diaria", functionSlug: "garcom",
    description: "Atendimento de salão para teste local fictício.", workDate: "2026-12-20",
    startsAt: "18:00", endsAt: "23:00", endsNextDay: false, amount: "180,00",
    closesOn: "2026-12-19", publishWorkplaceAddress: false,
  }, new Date("2026-12-11T12:00:00Z"));
  assert.equal(vacancy.ok, true);
  console.log("PASS: fresh migration 33 canonical entries; rerun; upgrade preserves inactive/renamed/name conflicts and extras; profile options and vacancy creation use the catalog.");
} finally {
  await fresh?.end();
  await old?.end();
  await admin.end();
  await rm(temp, { recursive: true, force: true });
}
// Server modules retain their shared connection pool; this isolated verifier owns the process.
process.exit(0);
