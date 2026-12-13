import assert from "node:assert/strict";
import { test } from "node:test";
import { isModerationAdmin, readContestDecision } from "../src/domain/moderation.ts";

const account = { email: "Equipe@Example.invalid", admin: true, demo: false, suspendedAt: null, deletedAt: null };

test("moderação exige cadastro ativo e e-mail explicitamente configurado", () => {
  assert.equal(isModerationAdmin(account, " equipe@example.invalid "), true);
  assert.equal(isModerationAdmin(account, undefined), false);
  assert.equal(isModerationAdmin(account, "*@example.invalid"), false);
  assert.equal(isModerationAdmin(account, "equipe@example.invalid, inválido"), false);
  assert.equal(isModerationAdmin({ ...account, admin: false }, "equipe@example.invalid"), false);
  assert.equal(isModerationAdmin({ ...account, demo: true }, "equipe@example.invalid"), false);
  assert.equal(isModerationAdmin({ ...account, suspendedAt: new Date() }, "equipe@example.invalid"), false);
  assert.equal(isModerationAdmin({ ...account, deletedAt: new Date() }, "equipe@example.invalid"), false);
});

test("decisão exige contestação válida, resolução reconhecida e justificativa", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const form = new FormData();
  form.set("contestId", id);
  form.set("decision", "mantido");
  form.set("reason", "  Avaliação revisada.  ");
  assert.deepEqual(readContestDecision(form), { id, status: "mantido", reason: "Avaliação revisada." });
  form.set("decision", "aberta");
  assert.equal(readContestDecision(form), null);
  form.set("decision", "removido");
  form.set("reason", "curta");
  assert.equal(readContestDecision(form), null);
  form.set("reason", "a".repeat(501));
  assert.equal(readContestDecision(form), null);
  form.set("reason", "Relato retirado da nota.");
  assert.equal(readContestDecision(form)?.status, "removido");
  form.set("contestId", "outro");
  assert.equal(readContestDecision(form), null);
});
