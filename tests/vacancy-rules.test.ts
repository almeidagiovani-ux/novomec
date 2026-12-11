import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPublicWorkplaceMapPlaces, filterOpenVacancies, mapResults, parseAmountCents, validateVacancyDraft } from "../src/domain/vacancy-rules.ts";

const now = new Date("2026-12-10T12:00:00.000Z");

test("valores de diária são interpretados em centavos com vírgula ou ponto decimal", () => {
  assert.equal(parseAmountCents("R$ 180,00"), 18_000);
  assert.equal(parseAmountCents("1.234,56"), 123_456);
  assert.equal(parseAmountCents("180.50"), 18_050);
  assert.equal(parseAmountCents("0"), null);
  assert.equal(parseAmountCents("180,999"), null);
});

test("diária válida é encerrada no começo do turno e conserva o valor exato", () => {
  const result = validateVacancyDraft({
    title: "Barman para sexta",
    type: "diaria",
    functionSlug: "barman",
    description: "Atendimento no bar durante o turno da noite.",
    workDate: "2026-12-12",
    startsAt: "18:00",
    endsAt: "23:00",
    endsNextDay: false,
    amount: "R$ 180,00",
    closesOn: "2026-12-12",
    publishWorkplaceAddress: true,
  }, ["barman"], now);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.amountCents, 18_000);
  assert.equal(result.value.closesAt.toISOString(), "2026-12-12T21:00:00.000Z");
});

test("vaga fixa aceita turno noturno, mas rejeita função, intervalo e prazo inválidos", () => {
  const base = {
    title: "Auxiliar de cozinha",
    type: "fixa",
    functionSlug: "auxiliar-de-cozinha",
    description: "Vaga fixa para apoiar a operação da cozinha.",
    workDate: "2026-12-15",
    startsAt: "23:00",
    endsAt: "02:00",
    endsNextDay: true,
    amount: "2.400,00",
    closesOn: "2026-12-14",
    publishWorkplaceAddress: false,
  };
  assert.equal(validateVacancyDraft(base, ["auxiliar-de-cozinha"], now).ok, true);
  const invalid = validateVacancyDraft({ ...base, functionSlug: "inventada", endsNextDay: false, closesOn: "2026-12-09" }, ["auxiliar-de-cozinha"], now);
  assert.equal(invalid.ok, false);
  if (!invalid.ok) {
    assert.ok(invalid.errors.functionSlug);
    assert.ok(invalid.errors.endsAt);
    assert.ok(invalid.errors.closesOn);
  }
});

test("coordenadas comerciais exigem consentimento, par completo e limites válidos", () => {
  const base = {
    title: "Barman para sexta",
    type: "diaria",
    functionSlug: "barman",
    description: "Atendimento no bar durante o turno da noite.",
    workDate: "2026-12-12",
    startsAt: "18:00",
    endsAt: "23:00",
    endsNextDay: false,
    amount: "180,00",
    closesOn: "2026-12-12",
    publishWorkplaceAddress: true,
    latitude: "-22,5648",
    longitude: "-47,4014",
  };
  const valid = validateVacancyDraft(base, ["barman"], now);
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value.latitude, -22.5648);
    assert.equal(valid.value.longitude, -47.4014);
  }
  const noConsent = validateVacancyDraft({ ...base, publishWorkplaceAddress: false }, ["barman"], now);
  assert.equal(noConsent.ok, false);
  if (!noConsent.ok) assert.ok(noConsent.errors.latitude && noConsent.errors.longitude);
  const partialPair = validateVacancyDraft({ ...base, longitude: "" }, ["barman"], now);
  assert.equal(partialPair.ok, false);
  if (!partialPair.ok) assert.ok(partialPair.errors.latitude && partialPair.errors.longitude);
  const outOfRange = validateVacancyDraft({ ...base, latitude: "91" }, ["barman"], now);
  assert.equal(outOfRange.ok, false);
  if (!outOfRange.ok) assert.ok(outOfRange.errors.latitude);
});

test("filtros da lista excluem vagas canceladas e expiradas", () => {
  const rows = [
    { id: "1", type: "diaria" as const, status: "aberta" as const, title: "Barman", functionSlug: "barman", city: "Limeira", neighborhood: "Centro", closesAt: new Date("2026-12-12T00:00:00Z") },
    { id: "2", type: "fixa" as const, status: "aberta" as const, title: "Cozinha", functionSlug: "auxiliar-de-cozinha", city: "Limeira", neighborhood: "Vila Cláudia", closesAt: new Date("2026-12-09T00:00:00Z") },
    { id: "3", type: "fixa" as const, status: "cancelada" as const, title: "Caixa", functionSlug: "caixa", city: "Limeira", neighborhood: "Centro", closesAt: new Date("2026-12-12T00:00:00Z") },
  ];
  assert.deepEqual(filterOpenVacancies(rows, { type: "diaria", functionSlug: "barman", search: "centro" }, now).map((item) => item.id), ["1"]);
  assert.deepEqual(filterOpenVacancies(rows, {}, now).map((item) => item.id), ["1"]);
});

test("estados do mapa separam vagas abertas de histórico recente de contratações", () => {
  const address = "Rua comercial 10, Centro";
  const point = { workplaceAddress: address, latitude: -22.56, longitude: -47.40 };
  const rows = [
    { id: "open-only", ownerUserId: "open-only-place", status: "aberta" as const, createdAt: new Date("2026-12-10T10:00:00Z"), closesAt: new Date("2026-12-12T00:00:00Z"), ...point },
    { id: "two-1", ownerUserId: "two-posts", status: "cancelada" as const, createdAt: new Date("2026-12-09T10:00:00Z"), closesAt: new Date("2026-12-10T00:00:00Z"), ...point },
    { id: "two-2", ownerUserId: "two-posts", status: "cancelada" as const, createdAt: new Date("2026-11-20T10:00:00Z"), closesAt: new Date("2026-11-21T00:00:00Z"), ...point },
    { id: "rec-1", ownerUserId: "recurrent-only", status: "cancelada" as const, createdAt: new Date("2026-12-09T10:00:00Z"), closesAt: new Date("2026-12-10T00:00:00Z"), ...point },
    { id: "rec-2", ownerUserId: "recurrent-only", status: "cancelada" as const, createdAt: new Date("2026-11-20T10:00:00Z"), closesAt: new Date("2026-11-21T00:00:00Z"), ...point },
    { id: "rec-3", ownerUserId: "recurrent-only", status: "cancelada" as const, createdAt: new Date("2026-10-20T10:00:00Z"), closesAt: new Date("2026-10-21T00:00:00Z"), ...point },
    { id: "both-open", ownerUserId: "both", status: "aberta" as const, createdAt: new Date("2026-12-10T10:00:00Z"), closesAt: new Date("2026-12-12T00:00:00Z"), ...point },
    { id: "both-2", ownerUserId: "both", status: "cancelada" as const, createdAt: new Date("2026-11-20T10:00:00Z"), closesAt: new Date("2026-11-21T00:00:00Z"), ...point },
    { id: "both-3", ownerUserId: "both", status: "cancelada" as const, createdAt: new Date("2026-10-20T10:00:00Z"), closesAt: new Date("2026-10-21T00:00:00Z"), ...point },
    { id: "old-1", ownerUserId: "outside-window", status: "cancelada" as const, createdAt: new Date("2026-09-10T10:00:00Z"), closesAt: new Date("2026-09-11T00:00:00Z"), ...point },
    { id: "old-2", ownerUserId: "outside-window", status: "cancelada" as const, createdAt: new Date("2026-09-01T10:00:00Z"), closesAt: new Date("2026-09-02T00:00:00Z"), ...point },
    { id: "old-3", ownerUserId: "outside-window", status: "cancelada" as const, createdAt: new Date("2026-08-30T10:00:00Z"), closesAt: new Date("2026-08-31T00:00:00Z"), ...point },
    { id: "boundary-1", ownerUserId: "at-boundary", status: "cancelada" as const, createdAt: new Date("2026-09-11T12:00:00.000Z"), closesAt: new Date("2026-09-12T00:00:00Z"), ...point },
    { id: "boundary-2", ownerUserId: "at-boundary", status: "cancelada" as const, createdAt: new Date("2026-09-20T12:00:00.000Z"), closesAt: new Date("2026-09-21T00:00:00Z"), ...point },
    { id: "boundary-3", ownerUserId: "at-boundary", status: "cancelada" as const, createdAt: new Date("2026-12-10T11:00:00.000Z"), closesAt: new Date("2026-12-11T00:00:00Z"), ...point },
    { id: "future-1", ownerUserId: "future-only", status: "cancelada" as const, createdAt: new Date("2026-12-11T12:00:00.000Z"), closesAt: new Date("2026-12-12T00:00:00Z"), ...point },
    { id: "future-2", ownerUserId: "future-only", status: "cancelada" as const, createdAt: new Date("2026-12-12T12:00:00.000Z"), closesAt: new Date("2026-12-13T00:00:00Z"), ...point },
    { id: "future-3", ownerUserId: "future-only", status: "cancelada" as const, createdAt: new Date("2026-12-13T12:00:00.000Z"), closesAt: new Date("2026-12-14T00:00:00Z"), ...point },
    { id: "private-1", ownerUserId: "private-location", status: "cancelada" as const, createdAt: new Date("2026-12-09T10:00:00Z"), closesAt: new Date("2026-12-10T00:00:00Z"), workplaceAddress: null, latitude: null, longitude: null },
    { id: "private-2", ownerUserId: "private-location", status: "cancelada" as const, createdAt: new Date("2026-12-08T10:00:00Z"), closesAt: new Date("2026-12-09T00:00:00Z"), workplaceAddress: null, latitude: null, longitude: null },
    { id: "private-3", ownerUserId: "private-location", status: "cancelada" as const, createdAt: new Date("2026-12-07T10:00:00Z"), closesAt: new Date("2026-12-08T00:00:00Z"), workplaceAddress: null, latitude: null, longitude: null },
    { id: "unknown", ownerUserId: "sem-local", status: "aberta" as const, createdAt: new Date("2026-12-09T10:00:00Z"), closesAt: new Date("2026-12-12T00:00:00Z"), workplaceAddress: null, latitude: null, longitude: null },
  ];
  assert.deepEqual(mapResults(rows, "abertas-agora", now).map((item) => item.id), ["open-only", "both-open"]);
  const frequent = mapResults(rows, "contratantes-frequentes", now);
  assert.deepEqual(new Set(frequent.map((item) => item.ownerUserId)), new Set(["recurrent-only", "both", "at-boundary"]));
  assert.equal(frequent.find((item) => item.ownerUserId === "recurrent-only")?.publicationsLast90Days, 3);
  assert.equal(frequent.find((item) => item.ownerUserId === "both")?.publicationsLast90Days, 3);
  assert.equal(frequent.some((item) => item.ownerUserId === "two-posts"), false, "duas publicações não qualificam");
  assert.equal(frequent.some((item) => item.ownerUserId === "outside-window"), false, "publicações fora da janela móvel não qualificam");
  assert.equal(frequent.find((item) => item.ownerUserId === "at-boundary")?.publicationsLast90Days, 3, "o instante exato de 90 dias integra a janela móvel");
  assert.equal(frequent.some((item) => item.ownerUserId === "future-only"), false, "publicações com data futura não contam");
  assert.equal(frequent.some((item) => item.ownerUserId === "private-location"), false, "histórico sem localização comercial autorizada não expõe um endereço");

  const duplicate = { id: "same-publication", ownerUserId: "duplicate-row", status: "cancelada" as const, createdAt: new Date("2026-12-09T12:00:00Z"), closesAt: new Date("2026-12-10T00:00:00Z"), ...point };
  assert.equal(mapResults([duplicate, duplicate, { ...duplicate, id: "another-publication" }], "contratantes-frequentes", now).length, 0, "linhas repetidas da mesma vaga contam uma única publicação");
});

test("projeção do mapa agrupa por estabelecimento, respeita filtros e não envia o endereço para o cliente", () => {
  const authorizedPoint = { workplaceAddress: "Rua comercial 10, Centro", latitude: -22.56, longitude: -47.4 };
  const rows = [
    { id: "bistro-open", ownerUserId: "business-1", demo: false, status: "aberta" as const, createdAt: new Date("2026-12-10T10:00:00Z"), closesAt: new Date("2026-12-12T00:00:00Z"), establishmentName: "Bistrô Estação", title: "Garçom para sexta", functionSlug: "garcom", functionName: "Garçom", type: "diaria" as const, city: "Limeira", neighborhood: "Centro", workDate: "2026-12-12", startsAt: "18:00", endsAt: "23:00", endsNextDay: false, amountCents: 18_000, ...authorizedPoint },
    { id: "bistro-old-1", ownerUserId: "business-1", demo: false, status: "cancelada" as const, createdAt: new Date("2026-12-01T10:00:00Z"), closesAt: new Date("2026-12-02T00:00:00Z"), establishmentName: "Bistrô Estação", title: "Garçom de evento", functionSlug: "garcom", functionName: "Garçom", type: "fixa" as const, city: "Limeira", neighborhood: "Centro", workDate: "2026-12-02", startsAt: "17:00", endsAt: "23:00", endsNextDay: false, amountCents: 18_000, ...authorizedPoint },
    { id: "bistro-old-2", ownerUserId: "business-1", demo: false, status: "cancelada" as const, createdAt: new Date("2026-11-30T10:00:00Z"), closesAt: new Date("2026-12-01T00:00:00Z"), establishmentName: "Bistrô Estação", title: "Auxiliar de cozinha", functionSlug: "auxiliar-de-cozinha", functionName: "Auxiliar de cozinha", type: "fixa" as const, city: "Limeira", neighborhood: "Centro", workDate: "2026-12-01", startsAt: "16:00", endsAt: "23:00", endsNextDay: false, amountCents: 18_000, workplaceAddress: null, latitude: null, longitude: null },
    { id: "fake-demo", ownerUserId: "business-demo", demo: true, status: "aberta" as const, createdAt: new Date("2026-12-10T10:00:00Z"), closesAt: new Date("2026-12-12T00:00:00Z"), establishmentName: "Exemplo fictício", title: "Garçom fictício", functionSlug: "garcom", functionName: "Garçom", type: "diaria" as const, city: "Limeira", neighborhood: "Centro", workDate: "2026-12-12", startsAt: "18:00", endsAt: "23:00", endsNextDay: false, amountCents: 18_000, ...authorizedPoint },
  ];
  const places = buildPublicWorkplaceMapPlaces(rows, { openNow: true, frequent: true, functionSlug: "garcom", city: "Limeira", neighborhood: "Centro" }, now);
  assert.equal(places.length, 1);
  assert.equal(places[0].establishmentName, "Bistrô Estação");
  assert.equal(places[0].hasOpenNow, true);
  assert.equal(places[0].hasFrequentHistory, true, "três publicações contam mesmo quando uma não tem autorização de localização");
  assert.equal(places[0].publicationsLast90Days, 3);
  assert.deepEqual(places[0].openVacancies.map((item) => item.id), ["bistro-open"]);
  assert.equal("workplaceAddress" in places[0], false, "o endereço completo não é enviado à interface do mapa");
  assert.equal("ownerUserId" in places[0], false, "o identificador interno do usuário não é enviado ao mapa");
  assert.equal(buildPublicWorkplaceMapPlaces(rows, { openNow: false, frequent: false }, now).length, 0);
  assert.equal(buildPublicWorkplaceMapPlaces(rows, { openNow: true, frequent: false, type: "fixa" }, now).length, 0, "filtros de tipo também alteram a camada de vagas abertas");
  assert.equal(buildPublicWorkplaceMapPlaces(rows, { openNow: false, frequent: true, search: "evento" }, now).length, 1, "filtro da vaga recorrente não inventa uma oportunidade aberta");
});

test("vagas abertas em endereço antigo não são agrupadas no ponto comercial mais recente", () => {
  const row = (id: string, status: "aberta" | "cancelada", createdAt: string, latitude: number) => ({
    id,
    ownerUserId: "moved-business",
    demo: false,
    status,
    createdAt: new Date(createdAt),
    closesAt: new Date(status === "aberta" ? "2026-12-15T00:00:00Z" : "2026-12-08T00:00:00Z"),
    workplaceAddress: `Rua comercial ${latitude}`,
    latitude,
    longitude: -47.4,
    establishmentName: "Estabelecimento que mudou",
    title: id,
    functionSlug: "garcom",
    functionName: "Garçom",
    type: "diaria" as const,
    city: "Limeira",
    neighborhood: "Centro",
    workDate: "2026-12-12",
    startsAt: "18:00",
    endsAt: "23:00",
    endsNextDay: false,
    amountCents: 18_000,
  });
  const places = buildPublicWorkplaceMapPlaces([
    row("open-old-address", "aberta", "2026-12-01T12:00:00Z", -22.5),
    row("history-new-address-1", "cancelada", "2026-12-09T12:00:00Z", -22.6),
    row("history-new-address-2", "cancelada", "2026-12-08T12:00:00Z", -22.6),
  ], { openNow: true, frequent: true }, now);
  assert.equal(places.length, 2);
  const oldAddress = places.find((place) => place.latitude === -22.5);
  const newAddress = places.find((place) => place.latitude === -22.6);
  assert.deepEqual(oldAddress?.openVacancies.map((item) => item.id), ["open-old-address"]);
  assert.equal(oldAddress?.hasFrequentHistory, false);
  assert.equal(newAddress?.hasOpenNow, false);
  assert.equal(newAddress?.hasFrequentHistory, true);
});
