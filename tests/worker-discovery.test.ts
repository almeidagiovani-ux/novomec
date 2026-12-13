import assert from "node:assert/strict";
import { test } from "node:test";
import { isAvailableForShift, parseRequestedShift, reserveRecentProfileExposure } from "../src/domain/worker-discovery.ts";

test("disponibilidade semanal cobre o turno inteiro e entende a virada da meia-noite", () => {
  const friday = [{ weekday: 5, startsAt: "18:00", endsAt: "23:00", endsNextDay: false }];
  assert.equal(isAvailableForShift({ date: "2026-12-11", startsAt: "18:00", endsAt: "23:00" }, friday, []), true);
  assert.equal(isAvailableForShift({ date: "2026-12-11", startsAt: "17:00", endsAt: "23:00" }, friday, []), false);

  const overnight = [{ weekday: 5, startsAt: "22:00", endsAt: "02:00", endsNextDay: true }];
  assert.equal(isAvailableForShift({ date: "2026-12-11", startsAt: "23:00", endsAt: "02:00" }, overnight, []), true);
  const previousDay = [{ weekday: 4, startsAt: "22:00", endsAt: "02:00", endsNextDay: true }];
  assert.equal(isAvailableForShift({ date: "2026-12-11", startsAt: "00:00", endsAt: "01:00" }, previousDay, []), true);
});

test("exceção datada indisponível prevalece e disponibilidade pontual completa a recorrência", () => {
  const weekly = [{ weekday: 5, startsAt: "18:00", endsAt: "23:00", endsNextDay: false }];
  const shift = { date: "2026-12-11", startsAt: "18:00", endsAt: "23:00" };
  assert.equal(isAvailableForShift(shift, weekly, [{ date: shift.date, kind: "indisponivel", startsAt: null, endsAt: null, endsNextDay: false }]), false);
  assert.equal(isAvailableForShift(shift, weekly, [{ date: shift.date, kind: "indisponivel", startsAt: "20:00", endsAt: "21:00", endsNextDay: false }]), false);
  assert.equal(isAvailableForShift({ date: "2026-12-12", startsAt: "12:00", endsAt: "15:00" }, weekly, [
    { date: "2026-12-12", kind: "disponivel", startsAt: "11:00", endsAt: "16:00", endsNextDay: false },
  ]), true);
});

test("filtro de turno só é aplicado quando data e os dois horários são válidos", () => {
  assert.deepEqual(parseRequestedShift({}), { requested: null, incomplete: false });
  assert.deepEqual(parseRequestedShift({ date: "2026-12-11" }), { requested: null, incomplete: true });
  assert.deepEqual(parseRequestedShift({ date: "2026-02-30", startsAt: "18:00", endsAt: "23:00" }), { requested: null, incomplete: true });
  assert.deepEqual(parseRequestedShift({ date: "2026-12-11", startsAt: "23:00", endsAt: "02:00" }), {
    requested: { date: "2026-12-11", startsAt: "23:00", endsAt: "02:00" }, incomplete: false,
  });
});

test("posições reservadas intercalam os cadastros mais recentes sem duplicar perfis antigos", () => {
  const ordinary = Array.from({ length: 6 }, (_, index) => ({ userId: `legacy-${index}`, createdAt: null }));
  const recent = Array.from({ length: 6 }, (_, index) => ({ userId: `recent-${index}`, createdAt: new Date(`2026-12-${String(10 - index).padStart(2, "0")}T12:00:00Z`) }));
  const result = reserveRecentProfileExposure([...ordinary, ...recent], 5);
  assert.equal(result.length, 12);
  assert.equal(result[4]?.candidate.userId, "recent-0");
  assert.equal(result[4]?.reservedExposure, true);
  assert.equal(result[9]?.candidate.userId, "recent-3");
  assert.equal(result[9]?.reservedExposure, true);
  assert.equal(new Set(result.map((entry) => entry.candidate.userId)).size, 12);
  assert.equal(result[0]?.reservedExposure, false);
});

test("recorte T: a ordem recebida (nota D4) é mantida fora das posições reservadas", () => {
  const at = (day: number) => new Date(`2026-12-${String(day).padStart(2, "0")}T12:00:00Z`);
  const byScore = [
    { userId: "melhor", createdAt: at(1) }, { userId: "segundo", createdAt: at(2) }, { userId: "terceiro", createdAt: at(3) },
    { userId: "quarto", createdAt: at(4) }, { userId: "quinto", createdAt: at(5) }, { userId: "novato", createdAt: at(9) },
  ];
  const result = reserveRecentProfileExposure(byScore, 5).map((entry) => `${entry.candidate.userId}${entry.reservedExposure ? "*" : ""}`);
  assert.deepEqual(result, ["melhor", "segundo", "terceiro", "quarto", "novato*", "quinto"]);
});
