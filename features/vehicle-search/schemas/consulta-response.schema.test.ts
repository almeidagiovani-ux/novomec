import { describe, expect, it } from "vitest";

import {
  consultaErrorResponseSchema,
  consultaVeiculoResponseSchema,
} from "./consulta-response.schema";

const decision = {
  estado: "indisponivel",
  confianca: "baixa",
  pontuacao: null,
  motivos: ["sem fonte compativel"],
  fontes: [],
  conflitos: [],
};

describe("vehicle consultation contracts", () => {
  it("accepts a deterministic consultation response", () => {
    const result = consultaVeiculoResponseSchema.safeParse({
      fonte: "cache",
      placa: "ABC1D23",
      marca: "MARCA QA",
      modelo: "MODELO QA",
      ano_modelo: 2024,
      curadoria: {
        motor: "deterministico-v1",
        filtros: decision,
        oleo: decision,
      },
    });
    expect(result.success).toBe(true);
  });

  it("rejects a response without curation evidence", () => {
    expect(
      consultaVeiculoResponseSchema.safeParse({ fonte: "cache", placa: "ABC1D23" }).success,
    ).toBe(false);
  });

  it("accepts traceable official technical evidence", () => {
    const result = consultaVeiculoResponseSchema.safeParse({
      fonte: "cache",
      placa: "ABC1D23",
      curadoria: { motor: "deterministico-v1", filtros: decision, oleo: decision },
      evidencias_tecnicas: {
        oleo: [
          {
            id: "evidence-1",
            estado: "fonte_oficial_proxima",
            confianca: "media",
            viscosidade_referencia: "SAE 5W-30",
            viscosidades_alternativas: [],
            capacidade_com_filtro_l: 4.5,
            aplicabilidade: "Ano proximo; requer confirmacao.",
            fonte: {
              id: "source-1",
              fabricante: "FABRICANTE QA",
              titulo: "Manual QA",
              url: "https://example.test/manual.pdf",
              oficial: true,
              consultado_em: "2026-07-14",
              hash_documento: "a".repeat(64),
            },
          },
        ],
      },
    });
    expect(result.success).toBe(true);
  });

  it("accepts the sanitized error contract", () => {
    expect(
      consultaErrorResponseSchema.safeParse({
        erro: "Veiculo nao encontrado.",
        error: {
          code: "VEHICLE_NOT_FOUND",
          message: "Veiculo nao encontrado.",
          fieldErrors: {},
        },
        requestId: "5e7ec0b4-42a7-49d0-9bb2-0ee751d98579",
      }).success,
    ).toBe(true);
  });
});
