import { describe, expect, it } from "vitest";

import {
  activationCodeHash,
  createActivationChallenge,
  generateActivationCode,
  verifyActivationCode,
} from "./activation-code";

describe("activation challenge", () => {
  it("gera código numérico de seis dígitos", () => {
    expect(generateActivationCode()).toMatch(/^\d{6}$/);
  });

  it("guarda somente hash salgado e valida em tempo constante", () => {
    const challenge = createActivationChallenge("pepper-de-teste-com-tamanho-suficiente");
    expect(challenge.codeHash).not.toContain(challenge.code);
    expect(
      verifyActivationCode({
        code: challenge.code,
        salt: challenge.codeSalt,
        expectedHash: challenge.codeHash,
        pepper: "pepper-de-teste-com-tamanho-suficiente",
      }),
    ).toBe(true);
    expect(
      activationCodeHash(
        challenge.code,
        `${challenge.codeSalt}x`,
        "pepper-de-teste-com-tamanho-suficiente",
      ),
    ).not.toBe(challenge.codeHash);
  });
});
