import assert from "node:assert/strict";
import { test } from "node:test";

const rules = await import("../src/domain/profile-rules.ts").catch(() => null);

const completeWorker = {
  worker: true,
  hirer: false,
  displayName: "Lia Demo",
  city: "Limeira",
  neighborhood: "Centro",
  bio: "",
  establishmentName: "",
  establishmentCity: "",
  establishmentNeighborhood: "",
  functions: [{ slug: "barman", level: "intermediario" }],
  availabilityWindows: [{ weekday: 5, startTime: "18:00", endTime: "23:30", endsNextDay: false }],
  availabilityExceptions: [],
};

test("perfil trabalhador aceita dados mínimos estruturados", () => {
  assert.ok(rules, "módulo de regras do perfil deve existir");
  if (!rules) return;
  assert.deepEqual(rules.validateProfileInput(completeWorker, ["barman"]), {
    ok: true,
    value: { ...completeWorker, establishmentCity: "Limeira" },
  });
});

test("perfil sem modo, função ou disponibilidade é rejeitado", () => {
  assert.ok(rules, "módulo de regras do perfil deve existir");
  if (!rules) return;
  assert.equal(rules.validateProfileInput({ ...completeWorker, worker: false, functions: [] }, ["barman"]).ok, false);
  assert.equal(rules.validateProfileInput({ ...completeWorker, functions: [] }, ["barman"]).ok, false);
  assert.equal(rules.validateProfileInput({ ...completeWorker, availabilityWindows: [] }, ["barman"]).ok, false);
});

test("perfil exige um modo e aceita os dados do contratante sem funções de trabalho", () => {
  assert.ok(rules);
  const hirer = { ...completeWorker, worker: false, hirer: true, establishmentName: "Bistrô fictício", functions: [], availabilityWindows: [] };
  assert.equal(rules.validateProfileInput(hirer, ["barman"]).ok, true);
  const both = rules.validateProfileInput({ ...completeWorker, hirer: true, establishmentName: hirer.establishmentName }, ["barman"]);
  assert.deepEqual(both, { ok: false, errors: { modes: "Escolha um único modo para continuar." } });
});

test("campos de texto, nível e janelas fora dos limites são rejeitados", () => {
  assert.ok(rules, "módulo de regras do perfil deve existir");
  if (!rules) return;
  assert.equal(rules.validateProfileInput({ ...completeWorker, bio: "x".repeat(161) }, ["barman"]).ok, false);
  assert.equal(rules.validateProfileInput({ ...completeWorker, functions: [{ slug: "barman", level: "senior" }] }, ["barman"]).ok, false);
  assert.equal(rules.validateProfileInput({ ...completeWorker, availabilityWindows: [{ weekday: 5, startTime: "23:30", endTime: "18:00", endsNextDay: false }] }, ["barman"]).ok, false);
});

test("competências inativas não aceitam novas seleções", () => {
  assert.ok(rules, "módulo de regras do perfil deve existir");
  if (!rules) return;
  assert.equal(rules.validateProfileInput(completeWorker, []).ok, false);
});

test("a linha principal deriva função, nível, período e bairro dos campos", () => {
  assert.ok(rules, "módulo de regras do perfil deve existir");
  if (!rules) return;
  assert.equal(rules.buildWorkerHeadline({
    functions: [{ name: "Barman", level: "intermediario", active: true }],
    availabilityWindows: [{ weekday: 5, startTime: "18:00", endTime: "23:30", endsNextDay: false }],
    neighborhood: "Centro",
  }), "Barman · intermediário · noites · Centro");
});

test("disponibilidade permite turno que termina no dia seguinte", () => {
  assert.ok(rules, "módulo de regras do perfil deve existir");
  if (!rules) return;
  const overnight = [{ weekday: 6, startTime: "19:00", endTime: "02:00", endsNextDay: true }];
  assert.equal(rules.validateProfileInput({ ...completeWorker, availabilityWindows: overnight }, ["barman"]).ok, true);
  assert.equal(rules.validateProfileInput({ ...completeWorker, availabilityWindows: [{ ...overnight[0], endsNextDay: false }] }, ["barman"]).ok, false);
});

test("pendências mínimas variam conforme os modos ativos", () => {
  assert.ok(rules, "módulo de regras do perfil deve existir");
  if (!rules) return;
  const empty = rules.getMissingProfileItems({ worker: false, hirer: false });
  assert.ok(empty.includes("Escolher um modo"));
  const hirer = rules.getMissingProfileItems({
    worker: false,
    hirer: true,
    profile: { displayName: "Rui", city: "Limeira", neighborhood: "Centro" },
  });
  assert.ok(hirer.includes("Informar estabelecimento"));
  const worker = rules.getMissingProfileItems({
    worker: true,
    hirer: false,
    profile: { displayName: "Lia", city: "Limeira", neighborhood: "Centro" },
    functions: [{ active: true }],
    availabilityWindows: [{ weekday: 5 }],
  });
  assert.deepEqual(worker, []);
});

test("parser alinha o fim do dia e rejeita linha de exceção parcial", () => {
  assert.ok(rules, "módulo de regras do perfil deve existir");
  if (!rules) return;
  const form = new FormData();
  form.append("exceptionDate", "2027-01-01");
  form.append("exceptionKind", "disponivel");
  form.append("exceptionStart", "20:00");
  form.append("exceptionEnd", "02:00");
  form.append("exceptionEndsNextDay", "true");
  form.append("exceptionDate", "2027-01-02");
  form.append("exceptionKind", "indisponivel");
  form.append("exceptionStart", "");
  form.append("exceptionEnd", "");
  form.append("exceptionEndsNextDay", "false");
  form.append("exceptionDate", "");
  form.append("exceptionKind", "indisponivel");
  form.append("exceptionStart", "22:00");
  form.append("exceptionEnd", "");
  form.append("exceptionEndsNextDay", "false");
  const parsed = rules.parseAvailabilityExceptions(form);
  assert.equal(parsed[0]?.endsNextDay, true);
  assert.equal(parsed[1]?.endsNextDay, false);
  assert.equal(parsed[2]?.date, "");
  assert.equal(rules.validateProfileInput({ ...completeWorker, availabilityExceptions: parsed }, ["barman"]).ok, false);
});

test("parser conserva vários intervalos no mesmo dia e só remove linhas marcadas", () => {
  assert.ok(rules, "módulo de regras do perfil deve existir");
  if (!rules) return;
  const form = new FormData();
  for (const [weekday, start, end, overnight] of [
    ["5", "18:00", "23:00", "false"],
    ["5", "23:00", "02:00", "true"],
    ["6", "09:00", "12:00", "false"],
  ]) {
    form.append("availabilityWeekday", weekday);
    form.append("availabilityStart", start);
    form.append("availabilityEnd", end);
    form.append("availabilityEndsNextDay", overnight);
  }
  form.append("removeAvailabilityWindow", "2");
  const parsed = rules.parseAvailabilityWindows(form);
  assert.deepEqual(parsed, [
    { weekday: 5, startTime: "18:00", endTime: "23:00", endsNextDay: false },
    { weekday: 5, startTime: "23:00", endTime: "02:00", endsNextDay: true },
  ]);
});
