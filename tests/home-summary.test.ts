import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { isAwaitingReturn } from "../src/domain/next-action.ts";

const now = new Date("2026-12-11T18:00:00-03:00");
const later = new Date("2026-12-12T18:00:00-03:00");
const earlier = new Date("2026-12-10T18:00:00-03:00");

test("interesse só espera retorno com vaga aberta e prazo ainda valendo", () => {
  assert.equal(isAwaitingReturn({ status: "ativo", vacancyStatus: "aberta", closesAt: later }, now), true);
  assert.equal(isAwaitingReturn({ status: "ativo", vacancyStatus: "aberta", closesAt: earlier }, now), false, "prazo vencido não é espera");
  assert.equal(isAwaitingReturn({ status: "ativo", vacancyStatus: "aberta", closesAt: now }, now), false, "prazo no instante atual já venceu");
  assert.equal(isAwaitingReturn({ status: "ativo", vacancyStatus: "cancelada", closesAt: later }, now), false);
  assert.equal(isAwaitingReturn({ status: "ativo", vacancyStatus: "fechada_com_alguem", closesAt: later }, now), false);
  assert.equal(isAwaitingReturn({ status: "retirado", vacancyStatus: "aberta", closesAt: later }, now), false);
  assert.equal(isAwaitingReturn({ status: "selecionado", vacancyStatus: "aberta", closesAt: later }, now), false);
});

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("Início usa a mesma regra de espera da página de interesses", () => {
  const summary = read("../src/server/home-summary.ts");
  assert.match(summary, /interests\.filter\(\(item\) => isAwaitingReturn\(item, now\)\)/);
  assert.doesNotMatch(summary, /function countInterestsToReview/);
});

test("contagem do Início e lista de candidaturas compartilham as regras de candidato revisável", () => {
  const source = read("../src/server/commitments.ts");
  const rules = source.match(/function reviewableCandidateClauses[\s\S]*?\r?\n}\r?\n/)?.[0] ?? "";
  for (const rule of [
    'eq(vacancyInterests.status, "ativo")',
    "eq(users.worker, true)",
    "eq(workerFunctions.functionSlug, vacancyFunctionSlug)",
    "eq(workerFunctions.active, true)",
    "eq(functionCatalog.active, true)",
    "eq(users.demo, false)",
  ]) assert.ok(rules.includes(rule), `regra ausente: ${rule}`);

  const list = source.match(/export async function listActiveCandidatesForOwner[\s\S]*?\r?\n}\r?\n/)?.[0] ?? "";
  const count = source.match(/export async function countReviewableCandidatesForOwner[\s\S]*?\r?\n}\r?\n/)?.[0] ?? "";
  assert.match(list, /\.\.\.reviewableCandidateClauses\(vacancy\.functionSlug\)/);
  assert.match(count, /\.\.\.reviewableCandidateClauses\(vacancies\.functionSlug\)/);
  assert.match(count, /eq\(vacancies\.status, "aberta"\)/);
  assert.match(count, /gt\(vacancies\.closesAt, now\)/);
  assert.match(count, /countDistinct\(vacancyInterests\.id\)/);
  assert.match(read("../src/server/home-summary.ts"), /countReviewableCandidatesForOwner\(userId, now\)/);
});
