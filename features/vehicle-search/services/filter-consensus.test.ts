import { describe, expect, it } from "vitest";

import type { AplicacaoFiltros } from "../types/vehicle";
import type { RankedCandidate } from "./curation-engine";
import { buildFilterConsensus } from "./filter-consensus";

function contender(
  id: string,
  engine: string,
  filters: NonNullable<AplicacaoFiltros["filtros"]>,
): RankedCandidate<AplicacaoFiltros> {
  const value: AplicacaoFiltros = {
    fabricante: "GENERAL MOTORS",
    origem: "catalogo_local",
    filtros: filters,
  };
  return {
    id,
    make: "GENERAL MOTORS",
    model: "CORSA",
    yearStart: 1994,
    yearEnd: 2001,
    engine,
    source: { nome: "catalogo", versao: id, verificado: true },
    authority: 5,
    signature: JSON.stringify(filters),
    value,
    reasons: ["compativel"],
    score: 97,
  };
}

describe("filter consensus", () => {
  it("keeps common filters and omits a category that differs across engines", () => {
    const result = buildFilterConsensus({
      marca: "CHEVROLET",
      modelo: "CORSA WIND",
      ano: 1999,
      motor: "1.0 EFI",
      contenders: [
        contender("16v", "1.0 16V", {
          ar_motor: { codigo: "ARL8832" },
          oleo: { codigo: "PSL619" },
          combustivel2: { codigo: "GI04/7" },
        }),
        contender("8v", "1.0 8V", {
          ar_motor: { codigo: "ARL8832" },
          oleo: { codigo: "PSL619" },
          combustivel2: null,
        }),
      ],
    });

    expect(result?.filters.filtros?.ar_motor?.codigo).toBe("ARL8832");
    expect(result?.filters.filtros?.oleo?.codigo).toBe("PSL619");
    expect(result?.filters.filtros?.combustivel2).toBeUndefined();
    expect(result?.decision.estado).toBe("requer_validacao");
    expect(result?.decision.conflitos).toContain(
      "segundo filtro de combustivel: as aplicacoes divergem; este item foi omitido.",
    );
  });

  it("fills the engine when every compatible application agrees", () => {
    const result = buildFilterConsensus({
      marca: "HONDA",
      modelo: "FIT LXL",
      ano: 2004,
      motor: null,
      contenders: [
        contender("catalog-a", "1.4 8V 80cv", { oleo: { codigo: "PSL55" } }),
        contender("catalog-b", "1.4 8V 80cv", { oleo: { codigo: "PSL55" } }),
      ],
    });

    expect(result?.filters.motor).toBe("1.4 8V 80cv");
    expect(result?.filters.aplicacao_display).toContain("Motor de catalogo: 1.4 8V 80cv");
  });

  it("keeps the shared displacement and valve count across compatible variants", () => {
    const result = buildFilterConsensus({
      marca: "VOLKSWAGEN",
      modelo: "VW/FOX 1.6",
      ano: 2004,
      motor: "1.6",
      contenders: [
        contender("103cv", "1.6 8V 103cv", { oleo: { codigo: "PSL560" } }),
        contender("base", "1.6 8V", { oleo: { codigo: "PSL560" } }),
      ],
    });

    expect(result?.filters.motor).toBe("1.6 8V");
    expect(result?.filters.aplicacao_display).toContain("Motor identificado: 1.6 8V");
  });
});
