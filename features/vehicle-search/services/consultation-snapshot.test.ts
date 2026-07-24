import { describe, expect, it } from "vitest";

import type { ConsultaVeiculo } from "../types/vehicle";
import { bestConsultation, consultationQuality } from "./consultation-snapshot";

const base: ConsultaVeiculo = {
  fonte: "cache",
  placa: "ABC1D23",
  marca: "HONDA",
  modelo: "FIT",
  motor: "1.4 8V",
  curadoria: {
    motor: "deterministico-v1",
    filtros: { estado: "recomendado", confianca: "media", motivos: [], fontes: [], conflitos: [] },
    oleo: { estado: "indisponivel", confianca: "baixa", motivos: [], fontes: [], conflitos: [] },
  },
};

describe("consultation snapshots", () => {
  it("keeps a richer persisted result instead of regressing", () => {
    const rich: ConsultaVeiculo = {
      ...base,
      lubrificantes: {
        oleo: { viscosity: "SAE 10W-30", capacityL: 3.6, certification: "API-SL" },
      },
      filtros: { filtros: { oleo: { codigo: "PSL55" }, ar_motor: { codigo: "ARL1031" } } },
    };
    expect(consultationQuality(rich)).toBeGreaterThan(consultationQuality(base));
    expect(bestConsultation(rich, base)).toBe(rich);
  });
});
