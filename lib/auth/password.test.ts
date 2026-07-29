import { describe, expect, it } from "vitest";

import {
  hashPassword,
  upgradeVerifiedLegacyPassword,
  validatePassword,
  verifyStoredPassword,
} from "./password";

describe("password Argon2id", () => {
  it("exige ao menos doze caracteres", () => {
    expect(validatePassword("curta")).toContain("12");
    expect(validatePassword("uma senha longa e boa")).toBeNull();
  });

  it("gera e valida hash Argon2id sem guardar a senha", async () => {
    const hash = await hashPassword("uma senha longa e boa");
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(hash).not.toContain("uma senha longa e boa");
    await expect(
      verifyStoredPassword({ password: "uma senha longa e boa", hash, algorithm: "argon2id" }),
    ).resolves.toBe(true);
  });

  it("migra uma senha legada curta já verificada sem afrouxar novas senhas", async () => {
    await expect(hashPassword("curta123")).rejects.toThrow("invalid_password");
    const hash = await upgradeVerifiedLegacyPassword("curta123");
    await expect(
      verifyStoredPassword({ password: "curta123", hash, algorithm: "argon2id" }),
    ).resolves.toBe(true);
  });
});
