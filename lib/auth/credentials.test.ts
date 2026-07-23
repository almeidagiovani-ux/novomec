import { afterEach, describe, expect, it } from "vitest";

import {
  createPasswordHash,
  verifyCredentials,
  verifyPasswordHash,
} from "./credentials";

const originalUsers = process.env.NOVOMEC_AUTH_USERS_B64;

afterEach(() => {
  if (originalUsers === undefined) delete process.env.NOVOMEC_AUTH_USERS_B64;
  else process.env.NOVOMEC_AUTH_USERS_B64 = originalUsers;
});

describe("auth credentials", () => {
  it("verifies the exact password without storing it", async () => {
    const stored = await createPasswordHash(
      "senha-forte",
      Buffer.from("0123456789abcdef"),
    );
    const users = Buffer.from(
      JSON.stringify({ version: 1, users: { mecanico: stored } }),
    ).toString("base64url");
    process.env.NOVOMEC_AUTH_USERS_B64 = users;

    await expect(verifyCredentials("MECANICO", "senha-forte")).resolves.toEqual({
      username: "mecanico",
    });
    await expect(verifyCredentials("mecanico", "outra-senha")).resolves.toBeNull();
    await expect(verifyPasswordHash("senha-forte", stored)).resolves.toBe(true);
  });
});
