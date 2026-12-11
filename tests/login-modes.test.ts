import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeLoginModes, encodeLoginMode, readAccountMode } from "../src/domain/login-modes.ts";

test("formulário e cookie exigem uma única escolha", () => {
  for (const mode of ["worker", "hirer"] as const) {
    const form = new FormData();
    form.set("mode", mode);
    assert.equal(readAccountMode(form), mode);
    assert.deepEqual(decodeLoginModes(encodeLoginMode(mode)), { worker: mode === "worker", hirer: mode === "hirer" });
  }
  for (const submitted of [[], ["worker", "hirer"], ["hirer", "hirer"], ["both"], [new Blob()]]) {
    const form = new FormData();
    for (const mode of submitted) form.append("mode", mode);
    assert.equal(readAccountMode(form), null);
  }
  const legacy = new FormData();
  legacy.set("mode-worker", "on");
  legacy.set("mode-hirer", "on");
  legacy.set("mode", "worker");
  assert.equal(readAccountMode(legacy), null);
  for (const cookie of [undefined, "00", "11", "worker"]) assert.equal(decodeLoginModes(cookie), null);
});
