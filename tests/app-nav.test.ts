import assert from "node:assert/strict";
import { test } from "node:test";
import { accountModeOf, activeNavHref, navItemsFor, showsAppNav } from "../src/domain/app-nav.ts";
import { decideNextAction, type NextActionInput } from "../src/domain/next-action.ts";

test("cada modo tem cinco destinos fixos, sem misturar trabalho e contratação", () => {
  assert.deepEqual(navItemsFor("trabalhar").map((item) => item.label), ["Início", "Vagas", "Interesses", "Agenda", "Perfil"]);
  assert.deepEqual(navItemsFor("contratar").map((item) => item.label), ["Início", "Minhas vagas", "Conversas", "Agenda", "Perfil"]);
  assert.equal(accountModeOf({ worker: true, hirer: false }), "trabalhar");
  assert.equal(accountModeOf({ worker: false, hirer: true }), "contratar");
  assert.equal(accountModeOf({ worker: true, hirer: true }), null);
  assert.equal(accountModeOf({ worker: false, hirer: false }), null);
});

test("o item ativo é o prefixo mais específico", () => {
  const worker = navItemsFor("trabalhar");
  assert.equal(activeNavHref(worker, "/conta"), "/conta");
  assert.equal(activeNavHref(worker, "/vagas"), "/vagas");
  assert.equal(activeNavHref(worker, "/vagas/abc-123"), "/vagas");
  assert.equal(activeNavHref(worker, "/vagas/interesses"), "/vagas/interesses");
  assert.equal(activeNavHref(worker, "/avisos"), null);
  const hirer = navItemsFor("contratar");
  assert.equal(activeNavHref(hirer, "/vagas/minhas/xyz/candidaturas"), "/vagas/minhas");
  assert.equal(activeNavHref(hirer, "/vagas/nova"), null);
  assert.equal(activeNavHref(hirer, "/conta/perfil"), "/conta/perfil");
  assert.equal(activeNavHref(hirer, "/conta"), "/conta");
});

test("a navegação do app fica fora da landing e da entrada", () => {
  assert.equal(showsAppNav("/"), false);
  assert.equal(showsAppNav("/entrar"), false);
  assert.equal(showsAppNav("/dev/demo"), false);
  assert.equal(showsAppNav("/conta"), true);
  assert.equal(showsAppNav("/vagas"), true);
});

const base: NextActionInput = {
  mode: "trabalhar", awaitingMyAcceptance: 0, awaitingWorkerAcceptance: 0,
  activeInterests: 0, interestsToReview: 0, publishedVacancies: 0,
};

test("profissional: seleção pendente vem antes de tudo e nunca diz confirmado", () => {
  const action = decideNextAction({ ...base, awaitingMyAcceptance: 1, activeInterests: 3 });
  assert.equal(action.kind, "worker-selected");
  assert.equal(action.primary.href, "/compromissos");
  assert.doesNotMatch(action.title + action.description, /confirmad[oa]\b(?! depois)/i);
  assert.match(decideNextAction({ ...base, awaitingMyAcceptance: 2 }).title, /2 diárias/);
  assert.equal(decideNextAction({ ...base, activeInterests: 2 }).kind, "worker-waiting");
  assert.equal(decideNextAction(base).kind, "worker-start");
  assert.equal(decideNextAction(base).primary.href, "/vagas");
});

test("contratante: candidaturas, depois aceite pendente, depois primeira vaga", () => {
  const hirer = { ...base, mode: "contratar" as const };
  assert.equal(decideNextAction({ ...hirer, interestsToReview: 1, awaitingWorkerAcceptance: 1 }).kind, "hirer-review");
  assert.match(decideNextAction({ ...hirer, interestsToReview: 1 }).description, /^1 pessoa demonstrou/);
  assert.match(decideNextAction({ ...hirer, interestsToReview: 4 }).description, /^4 pessoas demonstraram/);
  assert.equal(decideNextAction({ ...hirer, awaitingWorkerAcceptance: 1, publishedVacancies: 2 }).kind, "hirer-waiting");
  assert.equal(decideNextAction(hirer).kind, "hirer-start");
  assert.equal(decideNextAction({ ...hirer, publishedVacancies: 3 }).kind, "hirer-idle");
  for (const action of [decideNextAction(hirer), decideNextAction({ ...hirer, publishedVacancies: 1 })]) {
    assert.ok(action.secondary, "sempre há uma ação secundária útil");
  }
});

test("layout liga a navegação só para conta com modo e o Início usa a próxima ação", async () => {
  const { readFileSync } = await import("node:fs");
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
  const layout = read("../src/app/layout.tsx");
  const home = read("../src/app/conta/page.tsx");
  const nav = read("../src/app/_components/app-nav.tsx");
  assert.match(layout, /\{identity && <AppNav identity=\{identity\} unread=\{unread\} \/>\}/);
  assert.match(nav, /aria-current=\{active === item\.href \? "page" : undefined\}/);
  assert.match(nav, /if \(!showsAppNav\(pathname\)\) return null/);
  assert.match(home, /decideNextAction\(summary\.input\)/);
  assert.equal((home.match(/<h1[ >]/g) ?? []).length, 1);
});
