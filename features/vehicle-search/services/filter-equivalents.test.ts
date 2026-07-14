import { describe, expect, it } from "vitest";

import { buildLegacyEquivalents } from "./filter-equivalents";

describe("legacy filter equivalents", () => {
  it("rejects uncategorized and cross-category references", () => {
    const result = buildLegacyEquivalents("combustivel", [
      { marca: "Fram", codigo_marca: "PH3593A", categoria: null },
      { marca: "Mahle", codigo_marca: "OC259", categoria: "oleo" },
      { marca: "Bosch", codigo_marca: "F026403006", categoria: "combustivel" },
    ]);

    expect(result).toEqual({ Bosch: ["F026403006"] });
  });
});
