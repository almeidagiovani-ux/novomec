import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  activeFilterChips, commitmentGroup, commitmentNextStep, groupCommitments, groupOwnerVacancies, interestView,
  normalizeVacancyQuery, ownerVacancyView, panelFilterCount, sortInterests, vacancyListHref, vacancyReviewLines,
} from "../src/domain/discovery.ts";

const now = new Date("2026-12-11T18:00:00-03:00");
const later = new Date("2026-12-20T18:00:00-03:00");
const earlier = new Date("2026-12-01T18:00:00-03:00");
const names = new Map([["auxiliar-de-cozinha", "Auxiliar de cozinha"]]);

test("filtros: só valores aceitos pelo backend entram na URL", () => {
  assert.deepEqual(normalizeVacancyQuery({ type: "x", date: "11/12/2026", q: "  garçom  ", city: "" }), {
    q: "garçom", function: undefined, type: undefined, city: undefined, neighborhood: undefined, date: undefined,
  });
  assert.equal(vacancyListHref({}), "/vagas");
  assert.equal(vacancyListHref({ q: "bar", type: "diaria" }, 2), "/vagas?q=bar&type=diaria&page=2");
  assert.equal(vacancyListHref({ q: "bar" }, 1), "/vagas?q=bar");
});

test("chip remove um filtro, mantém os outros e volta à primeira página", () => {
  const query = { q: "cozinha", function: "auxiliar-de-cozinha", city: "Limeira", date: "2026-12-20", page: "3" };
  const chips = activeFilterChips(query, names);
  assert.deepEqual(chips.map((chip) => chip.label), ["“cozinha”", "Auxiliar de cozinha", "Cidade: Limeira", "Dia 20/12/2026"]);
  const city = chips.find((chip) => chip.key === "city");
  assert.equal(city?.removeHref, "/vagas?q=cozinha&function=auxiliar-de-cozinha&date=2026-12-20");
  assert.equal(panelFilterCount(query), 3, "a busca fica fora da contagem do painel");
  assert.deepEqual(activeFilterChips({}, names), []);
});

const interest = (overrides: Partial<Parameters<typeof interestView>[0]>) => ({
  status: "ativo" as const, vacancyStatus: "aberta" as const, commitmentStatus: null,
  closesAt: later, workDate: "2026-12-20", startsAt: "18:00", ...overrides,
});

test("interesses usam rótulos que espelham estados reais", () => {
  assert.deepEqual(interestView(interest({}), now), { label: "Aguardando retorno", tone: "waiting", next: "ver-vaga" });
  assert.equal(interestView(interest({ closesAt: earlier }), now).label, "Vaga encerrada");
  assert.equal(interestView(interest({ vacancyStatus: "fechada_com_alguem" }), now).label, "Vaga encerrada");
  assert.equal(interestView(interest({ vacancyStatus: "cancelada" }), now).label, "Vaga encerrada");
  assert.equal(interestView(interest({ status: "retirado" }), now).label, "Interesse retirado");
  const selected = interestView(interest({ status: "selecionado", vacancyStatus: "fechada_com_alguem", commitmentStatus: "aguardando_aceite" }), now);
  assert.equal(selected.label, "Selecionado: confirme até 20/12 às 18:00");
  assert.equal(selected.next, "responder");
  assert.equal(interestView(interest({ status: "selecionado", commitmentStatus: "aguardando_aceite", workDate: "2026-12-01" }), now).label, "Prazo de confirmação encerrado");
  assert.equal(interestView(interest({ status: "selecionado", commitmentStatus: "confirmado" }), now).label, "Compromisso confirmado");
  for (const view of [interestView(interest({ closesAt: earlier }), now), interestView(interest({ status: "retirado" }), now)]) {
    assert.doesNotMatch(view.label, /recusad/i);
  }
});

test("interesses que pedem resposta vêm primeiro, mantendo a ordem dentro do grupo", () => {
  const items = [
    interest({ status: "retirado" }),
    interest({}),
    interest({ status: "selecionado", commitmentStatus: "aguardando_aceite" }),
    interest({ closesAt: earlier }),
  ];
  assert.deepEqual(sortInterests(items, now).map((item) => interestView(item, now).tone), ["action", "waiting", "neutral", "neutral"]);
  assert.equal(sortInterests(items, now)[2], items[0]);
});

const owned = (overrides: Partial<Parameters<typeof ownerVacancyView>[0]>) => ({
  status: "aberta" as const, commitmentStatus: null, closesAt: later, workDate: "2026-12-20", startsAt: "18:00", ...overrides,
});

test("minhas vagas: estado operacional e próximos turnos primeiro", () => {
  assert.equal(ownerVacancyView(owned({}), now).group, "abertas");
  assert.equal(ownerVacancyView(owned({ closesAt: earlier }), now).label, "Prazo encerrado");
  assert.equal(ownerVacancyView(owned({ status: "fechada_com_alguem", commitmentStatus: "aguardando_aceite" }), now).label, "Aguardando aceite do profissional");
  assert.equal(ownerVacancyView(owned({ status: "fechada_com_alguem", commitmentStatus: "confirmado", workDate: "2026-12-01" }), now).group, "encerradas");
  const groups = groupOwnerVacancies([owned({ workDate: "2026-12-25" }), owned({ workDate: "2026-12-15" }), owned({ status: "cancelada" })], now);
  assert.deepEqual(groups.abertas.map((item) => item.workDate), ["2026-12-15", "2026-12-25"]);
  assert.equal(groups.encerradas.length, 1);
});

const commitment = (overrides: Partial<Parameters<typeof commitmentGroup>[0]>) => ({
  status: "aguardando_aceite" as const, side: "trabalhador" as const, workDate: "2026-12-20", startsAt: "18:00", ...overrides,
});

test("compromissos: precisa de ação, confirmados e histórico", () => {
  assert.equal(commitmentGroup(commitment({}), now), "acao");
  assert.equal(commitmentGroup(commitment({ status: "confirmado" }), now), "confirmados");
  assert.equal(commitmentGroup(commitment({ status: "confirmado", workDate: "2026-12-01" }), now), "historico");
  assert.equal(commitmentGroup(commitment({ workDate: "2026-12-01" }), now), "historico", "aceite vencido vai para o histórico");
  assert.equal(commitmentGroup(commitment({ status: "cancelado_antes_inicio" }), now), "historico");
  const groups = groupCommitments([commitment({}), commitment({ status: "confirmado" }), commitment({ status: "cancelado_antes_inicio" })], now);
  assert.deepEqual([groups.acao.length, groups.confirmados.length, groups.historico.length], [1, 1, 1]);
});

test("cada compromisso pendente diz quem age e até quando", () => {
  assert.equal(commitmentNextStep(commitment({}), now), "Você precisa aceitar até 20/12 às 18:00, horário do início.");
  assert.equal(commitmentNextStep(commitment({ side: "contratante" }), now), "O profissional precisa aceitar até 20/12 às 18:00, horário do início.");
  assert.equal(commitmentNextStep(commitment({ status: "confirmado" }), now), null);
  assert.equal(commitmentNextStep(commitment({ workDate: "2026-12-01" }), now), null);
});

test("revisão da nova vaga mostra exatamente os termos, sem inventar valor", () => {
  const lines = Object.fromEntries(vacancyReviewLines({
    functionSlug: "auxiliar-de-cozinha", title: "Auxiliar sexta", type: "diaria", workDate: "2026-12-20",
    startsAt: "22:00", endsAt: "02:00", endsNextDay: "on", amount: "1.180,50", closesOn: "2026-12-19",
  }, names).map((line) => [line.label, line.value]));
  assert.equal(lines["Função"], "Auxiliar de cozinha");
  assert.equal(lines["Horário"], "22:00 às 02:00 (termina no dia seguinte)");
  assert.match(lines["Valor"], /^R\$\s1\.180,50 pela diária$/);
  assert.equal(lines["Local"], "Só bairro e cidade");
  const empty = Object.fromEntries(vacancyReviewLines({ type: "fixa", amount: "0" }, names).map((line) => [line.label, line.value]));
  assert.equal(empty["Valor"], "A preencher", "nunca mostra R$ 0,00");
  assert.equal(empty["Função"], "A preencher");
  assert.equal(empty["Tipo"], "Vaga fixa");
});

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("telas usam a microcopy do plano", () => {
  const list = read("../src/app/vagas/page.tsx");
  for (const text of ["Função ou palavra-chave", "Ex.: auxiliar de cozinha", "Limpar filtros", "Ainda não há vagas abertas com essa combinação.", "Não conseguimos carregar as vagas. Seus filtros foram mantidos.", "Tentar de novo", "Aplicar filtros"]) {
    assert.ok(list.includes(text), text);
  }
  const detail = read("../src/app/vagas/[id]/page.tsx");
  for (const text of ["Demonstrar interesse", "Entrar para demonstrar interesse", "Interesse registrado", "Você pode acompanhar o retorno em"]) assert.ok(detail.includes(text), text);
  assert.match(read("../src/app/vagas/[id]/not-found.tsx"), /Esta vaga foi encerrada/);
  const commitments = read("../src/app/compromissos/page.tsx");
  for (const text of ["Precisa de ação", "Confirmados", "Histórico"]) assert.ok(commitments.includes(text), text);
  const form = read("../src/app/vagas/vacancy-form.tsx");
  for (const text of ["O trabalho", "Quando e quanto", "Local e revisão", "Como a vaga vai aparecer", "Publicar vaga"]) assert.ok(form.includes(text), text);
  assert.match(read("../src/app/vagas/minhas/[id]/candidaturas/page.tsx"), /A seleção encerra a vaga e envia o combinado para/);
});
