import assert from "node:assert/strict";
import test from "node:test";
import { authRequestMatchesOrigin, parseAuthOrigin } from "../src/domain/auth-origin.ts";

test("OAuth requires a bare canonical origin and allows HTTP only on loopback", () => {
  assert.equal(parseAuthOrigin("https://novomec.com.br")?.origin, "https://novomec.com.br");
  assert.equal(parseAuthOrigin("http://localhost:3000")?.origin, "http://localhost:3000");
  for (const input of [undefined, "invalid", "http://novomec.com.br", "https://novomec.com.br/api/auth", "https://novomec.com.br?x=1", "https://user@novomec.com.br"]) {
    assert.equal(parseAuthOrigin(input), null);
  }
});

test("auth requires the canonical host and a single trusted HTTPS value", () => {
  const origin = new URL("https://novomec.com.br");
  const canonical = { host: origin.host, "x-forwarded-host": origin.host, "x-forwarded-proto": "https" };
  assert.equal(authRequestMatchesOrigin(new Headers(canonical), origin), true);
  for (const override of [
    { host: "www.novomec.com.br" },
    { "x-forwarded-host": "www.novomec.com.br" },
    { "x-forwarded-host": "novomec.com.br, invalid.example" },
    { "x-forwarded-proto": "http" },
    { "x-forwarded-proto": "https,http" },
  ]) {
    assert.equal(authRequestMatchesOrigin(new Headers({ ...canonical, ...override }), origin), false);
  }
});
