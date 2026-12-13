import assert from "node:assert/strict";
import { test } from "node:test";
import {
  badgeText, dateChip, functionIconFor, initialsOf, navBadges, saoPauloDate, shiftLabel, shortTime, toggleQueryHref, toggleWeekday,
} from "../src/domain/app-shell.ts";

test("iniciais do avatar", () => {
  assert.equal(initialsOf("Marina Souza Lima"), "ML");
  assert.equal(initialsOf("  ana  "), "A");
  assert.equal(initialsOf("Érica da Silva"), "ÉS");
  assert.equal(initialsOf(""), "?");
  assert.equal(initialsOf(null), "?");
});

test("contadores da navegação seguem o modo da conta", () => {
  const input = { activeInterests: 3, awaitingMyAcceptance: 1, awaitingWorkerAcceptance: 2, interestsToReview: 4 };
  assert.deepEqual(navBadges(input, "trabalhar"), { interests: 3, agenda: 1 });
  assert.deepEqual(navBadges(input, "contratar"), { candidates: 4, agenda: 2 });
  assert.equal(badgeText(0), null);
  assert.equal(badgeText(undefined), null);
  assert.equal(badgeText(3), "3");
  assert.equal(badgeText(12), "9+");
});

test("ícone da função vem da categoria do catálogo", () => {
  assert.equal(functionIconFor("garcom"), "dining");
  assert.equal(functionIconFor("barman"), "bar");
  assert.equal(functionIconFor("auxiliar-de-cozinha"), "kitchen");
  assert.equal(functionIconFor("funcao-desconhecida"), "operations");
});

test("chip de data usa o dia de São Paulo", () => {
  // 13/12 às 01:00 UTC ainda é 12/12 em São Paulo.
  const now = new Date("2026-12-13T01:00:00Z");
  assert.equal(saoPauloDate(now), "2026-12-12");
  assert.deepEqual(dateChip("2026-12-12", now), { label: "Hoje", tone: "today" });
  assert.deepEqual(dateChip("2026-12-13", now), { label: "Amanhã", tone: "soon" });
  assert.deepEqual(dateChip("2026-12-18", now), { label: "Sex, 18/12", tone: "later" });
});

test("horários curtos", () => {
  assert.equal(shortTime("18:00"), "18h");
  assert.equal(shortTime("08:30:00"), "8h30");
  assert.equal(shiftLabel({ startsAt: "22:00", endsAt: "04:00", endsNextDay: true }), "22h–4h (+1 dia)");
});

test("alternar um dia da semana", () => {
  const make = (weekday: number) => ({ weekday, startTime: "", endTime: "" });
  const windows = [make(1), { weekday: 1, startTime: "18:00", endTime: "23:00" }, make(5)];
  assert.deepEqual(toggleWeekday(windows, 1, make).map((item) => item.weekday), [5]);
  assert.deepEqual(toggleWeekday(windows, 3, make).map((item) => item.weekday), [1, 1, 3, 5]);
});

test("alternar filtro rápido mantém os outros e volta à página 1", () => {
  assert.equal(toggleQueryHref("/vagas", { q: "garçom", page: "3" }, "city", "Limeira"), "/vagas?q=gar%C3%A7om&city=Limeira");
  assert.equal(toggleQueryHref("/vagas", { city: "Limeira", type: "diaria" }, "city", "Limeira"), "/vagas?type=diaria");
  assert.equal(toggleQueryHref("/vagas", { publicada: "1" }, "type", "fixa"), "/vagas?type=fixa");
  assert.equal(toggleQueryHref("/vagas", { type: "fixa" }, "type", "fixa"), "/vagas");
});
