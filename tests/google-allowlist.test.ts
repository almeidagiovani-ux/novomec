import assert from "node:assert/strict";
import { test } from "node:test";
import { isGoogleProfileAllowed, parseGoogleAllowedEmails } from "../src/domain/google-allowlist.ts";

test("a lista aceita somente endereços exatos e rejeita a configuração inteira quando uma entrada é inválida", () => {
  assert.deepEqual(
    [...(parseGoogleAllowedEmails(" A.B+teste@Example.Invalid , segunda@example.invalid ") ?? [])],
    ["a.b+teste@example.invalid", "segunda@example.invalid"],
  );
  for (const value of [undefined, "", " ", "*@example.invalid", "@example.invalid", "example.invalid",
    "a@example.invalid,", "a@example.invalid,*@example.invalid", "a@example.invalid\n",
    "a@-example.invalid", "a..b@example.invalid", "Á@example.invalid"]) {
    assert.equal(parseGoogleAllowedEmails(value), null);
  }
});

test("o e-mail exato do perfil Google precisa estar verificado e corresponder à identidade OAuth", () => {
  const allowed = parseGoogleAllowedEmails("a.b@example.invalid");
  assert.ok(allowed);
  const profile = { sub: "synthetic-subject", email: " A.B@Example.Invalid ", email_verified: true };
  assert.equal(isGoogleProfileAllowed(profile, "synthetic-subject", allowed), true);
  for (const email of ["ab@example.invalid", "a.b+tag@example.invalid", "other@example.invalid", undefined]) {
    assert.equal(isGoogleProfileAllowed({ ...profile, email }, "synthetic-subject", allowed), false);
  }
  for (const email_verified of [false, undefined, "true", 1]) {
    assert.equal(isGoogleProfileAllowed({ ...profile, email_verified }, "synthetic-subject", allowed), false);
  }
  assert.equal(isGoogleProfileAllowed(profile, "another-subject", allowed), false);
  assert.equal(isGoogleProfileAllowed(profile, "", allowed), false);
  assert.equal(isGoogleProfileAllowed(undefined, "synthetic-subject", allowed), false);
});
