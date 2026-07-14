import { describe, it, expect } from "vitest";
import {
  normalizarPlaca,
  detectarFormato,
  formatarPlaca,
  placaValida,
  placaSchema,
  searchVehicleSchema,
} from "./search-vehicle.schema";

describe("normalizarPlaca", () => {
  it("uppercase, remove separadores e limita a 7 (TC-05d)", () => {
    expect(normalizarPlaca("abc-1234 ")).toBe("ABC1234");
    expect(normalizarPlaca("abc1d23")).toBe("ABC1D23");
    expect(normalizarPlaca("ABC12345678")).toBe("ABC1234");
  });

  it("lida com entrada vazia/undefined", () => {
    expect(normalizarPlaca("")).toBe("");
    // @ts-expect-error validação de robustez em runtime
    expect(normalizarPlaca(undefined)).toBe("");
  });
});

describe("detectarFormato", () => {
  it("reconhece placa antiga (TC-05a)", () => {
    expect(detectarFormato("ABC1234")).toBe("antiga");
  });
  it("reconhece placa Mercosul (TC-05b)", () => {
    expect(detectarFormato("ABC1D23")).toBe("mercosul");
  });
  it("rejeita formatos inválidos (TC-05c)", () => {
    expect(detectarFormato("AB12")).toBeNull();
    expect(detectarFormato("12345AB")).toBeNull();
    expect(detectarFormato("ABCD123")).toBeNull();
  });
});

describe("placaValida", () => {
  it("valida ambos os formatos e normaliza a entrada", () => {
    expect(placaValida("abc-1234")).toBe(true);
    expect(placaValida("abc1d23")).toBe(true);
    expect(placaValida("ab12")).toBe(false);
    expect(placaValida("")).toBe(false);
  });
});

describe("formatarPlaca", () => {
  it("insere espaço após os 3 primeiros caracteres", () => {
    expect(formatarPlaca("ABC1234")).toBe("ABC 1234");
    expect(formatarPlaca("abc1d23")).toBe("ABC 1D23");
  });
  it("retorna normalizado quando incompleta", () => {
    expect(formatarPlaca("AB1")).toBe("AB1");
  });
});

describe("placaSchema", () => {
  it("aceita e normaliza placa válida", () => {
    expect(placaSchema.parse("abc-1234")).toBe("ABC1234");
  });
  it("rejeita tamanho incorreto", () => {
    const r = placaSchema.safeParse("ab12");
    expect(r.success).toBe(false);
  });
  it("rejeita formato inválido de 7 caracteres", () => {
    const r = placaSchema.safeParse("ABCD123");
    expect(r.success).toBe(false);
  });
});

describe("searchVehicleSchema", () => {
  it("normaliza o campo placa no objeto de saída", () => {
    const r = searchVehicleSchema.parse({ placa: "abc1d23" });
    expect(r.placa).toBe("ABC1D23");
  });
});
