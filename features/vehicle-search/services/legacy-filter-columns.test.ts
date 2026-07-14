import { describe, expect, it } from "vitest";

import { mapLegacyFilterColumns } from "./legacy-filter-columns";

describe("legacy Tecfil columns", () => {
  it("maps the second lubricant and first fuel columns to their real categories", () => {
    const filters = mapLegacyFilterColumns({
      FiltroArCabine: "ACP704",
      FiltroAr1: "ARL1031",
      FiltroLub1: "PSL55",
      FiltroComb1: "TM5",
      FiltroComb2: "FBT2356",
      FiltroTransmissao: null,
      FiltroCambioAuto: null,
    });

    expect(filters.oleo).toEqual({
      codigo: "PSL55",
      alternativas_catalogo: ["TM5"],
    });
    expect(filters.combustivel?.codigo).toBe("FBT2356");
    expect(filters.combustivel2).toBeNull();
  });
});
