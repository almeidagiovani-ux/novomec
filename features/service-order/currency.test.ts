import { describe, expect, it } from "vitest";

import {
  currencyInputToCents,
  formatCurrencyInput,
  MAX_CURRENCY_CENTS,
} from "./currency";

describe("máscara de moeda", () => {
  it("formata centavos no padrão brasileiro", () => {
    expect(formatCurrencyInput(0)).toBe("R$ 0,00");
    expect(formatCurrencyInput(123456)).toBe("R$ 1.234,56");
  });

  it("interpreta o valor mascarado sem ponto flutuante", () => {
    expect(currencyInputToCents("R$ 1.234,56")).toBe(123456);
    expect(currencyInputToCents("")).toBeNull();
  });

  it("mantém o limite monetário aceito pela API", () => {
    expect(formatCurrencyInput(MAX_CURRENCY_CENTS)).toBe("R$ 1.000.000,00");
  });
});
