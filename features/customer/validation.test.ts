import { describe, expect, it } from "vitest";

import {
  formatCpfCnpj,
  formatSaoPauloPhone,
  isValidBrazilianDocument,
  isValidSaoPauloPhone,
} from "./validation";

describe("customer validation", () => {
  it("validates CPF and CNPJ check digits", () => {
    expect(isValidBrazilianDocument("529.982.247-25")).toBe(true);
    expect(isValidBrazilianDocument("04.252.011/0001-10")).toBe(true);
    expect(isValidBrazilianDocument("111.111.111-11")).toBe(false);
  });

  it("accepts Sao Paulo phone formats and applies masks", () => {
    expect(isValidSaoPauloPhone("(19) 99999-0000")).toBe(true);
    expect(isValidSaoPauloPhone("(21) 99999-0000")).toBe(false);
    expect(formatSaoPauloPhone("19999990000")).toBe("(19) 99999-0000");
    expect(formatCpfCnpj("52998224725")).toBe("529.982.247-25");
  });
});
