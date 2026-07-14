import { describe, expect, it } from "vitest";

import { classifyVehicleType, inferEngineDisplacement } from "./vehicle-type";

describe("vehicle type", () => {
  it("uses the explicit vehicle type returned by the plate provider", () => {
    const raw = { tipo: "MOTOCICLO", cilindradas: 124 };

    expect(classifyVehicleType({ raw })).toBe("moto");
    expect(inferEngineDisplacement(raw, "moto")).toBe("124 cc");
  });

  it("recognizes a motorcycle from the catalog air-filter family", () => {
    expect(classifyVehicleType({ raw: {}, filterCodes: ["ARM443/1", "GU87"] })).toBe("moto");
  });

  it("keeps ordinary automotive catalog entries in the light-vehicle base", () => {
    expect(classifyVehicleType({ raw: {}, filterCodes: ["ARL1031", "PSL55"] })).toBe("leve");
    expect(inferEngineDisplacement({ cilindradas: 1399 }, "leve")).toBeNull();
  });

  it("reads nested provider metadata without depending on one response shape", () => {
    expect(classifyVehicleType({ raw: { data: { tipoVeiculo: "Motocicleta" } } })).toBe("moto");
  });
});
