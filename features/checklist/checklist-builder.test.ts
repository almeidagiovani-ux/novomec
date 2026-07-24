import { describe, expect, it } from "vitest";

import type { ConsultaVeiculo } from "@/features/vehicle-search/types/vehicle";
import { buildChecklistItems } from "./checklist-builder";

const consultation: ConsultaVeiculo = {
  fonte: "cache",
  placa: "DKE0G96",
  marca: "HONDA",
  modelo: "FIT LXL",
  motor: "1.4 8V",
  lubrificantes: { oleo: { viscosity: "SAE 10W-30", capacityL: 3.6 } },
  filtros: {
    filtros: {
      oleo: {
        codigo: "PSL55",
        equivalentes: { Fram: ["PH5949"], Vox: ["LB55"], "MANN-FILTER": ["W610/3"] },
      },
    },
  },
  curadoria: {
    motor: "deterministico-v1",
    filtros: { estado: "confirmado", confianca: "alta", motivos: [], fontes: [], conflitos: [] },
    oleo: { estado: "recomendado", confianca: "alta", motivos: [], fontes: [], conflitos: [] },
  },
};

describe("checklist builder", () => {
  it("turns consultation data into practical checklist references", () => {
    const items = buildChecklistItems(consultation);
    expect(items.find((item) => item.chave === "oleo_motor")?.referencia).toContain("SAE 10W-30");
    expect(items.find((item) => item.chave === "filtro_oleo")?.referencia).toBe(
      "PSL55 · Vox LB55 · MANN-FILTER W610/3",
    );
    expect(items.some((item) => item.chave === "pneus_estado")).toBe(true);
  });
});
