import { describe, expect, it } from "vitest";

import { completeOilFields, isTechnicalCertification } from "./oil-field-composer";

describe("oil field composer", () => {
  it("complements a missing capacity from the same engine family", () => {
    const result = completeOilFields({
      make: "VOLKSWAGEN",
      makeAliases: ["VW"],
      model: "VW/FOX 1.6",
      year: 2004,
      engine: "1.6 8V",
      base: { viscosity: "SAE 5W-40", capacityL: null, certification: "VW 502 00" },
      candidates: [
        {
          id: "fox-16",
          make: "VOLKSWAGEN",
          model: "FOX",
          engine: "1.6 L4 MPI 8V",
          yearStart: 2009,
          yearEnd: 2019,
          viscosity: null,
          capacityL: 4,
          certification: null,
          authority: "fabricante_lubrificante",
          sourceTitle: "Catalogo tecnico A",
        },
        {
          id: "fox-10",
          make: "VOLKSWAGEN",
          model: "FOX",
          engine: "1.0 8V",
          yearStart: 2004,
          yearEnd: 2014,
          viscosity: "5W-40",
          capacityL: 3.3,
          certification: null,
          authority: "fabricante_lubrificante",
          sourceTitle: "Catalogo tecnico B",
        },
      ],
    });

    expect(result.value).toEqual({
      viscosity: "SAE 5W-40",
      capacityL: 4,
      certification: "VW 502 00",
    });
    expect(result.supplemented).toEqual(["capacityL"]);
  });

  it("does not choose between conflicting values with the same rank", () => {
    const common = {
      make: "MARCA",
      model: "MODELO",
      engine: "1.6 8V",
      yearStart: 2010,
      yearEnd: 2015,
      viscosity: null,
      certification: null,
      authority: "fabricante_lubrificante",
      sourceTitle: "Catalogo",
    };
    const result = completeOilFields({
      make: "MARCA",
      makeAliases: [],
      model: "MODELO",
      year: 2012,
      engine: "1.6 8V",
      base: { viscosity: null, capacityL: null, certification: null },
      candidates: [
        { ...common, id: "a", capacityL: 3.5 },
        { ...common, id: "b", capacityL: 4 },
      ],
    });

    expect(result.value.capacityL).toBeNull();
  });

  it("rejects product names stored in the certification column", () => {
    expect(isTechnicalCertification("ULTRA")).toBe(false);
    expect(isTechnicalCertification("API-SN; VW 502 00 / 505 00")).toBe(true);
  });
});
