import { describe, expect, it } from "vitest";

import { sortFilterBrands } from "./constants";

describe("filter brand priority", () => {
  it("shows VOX, MANN and WEGA before other brands", () => {
    const sorted = sortFilterBrands([
      ["Fram", ["A"]],
      ["Wega", ["B"]],
      ["MANN-FILTER", ["C"]],
      ["Vox", ["D"]],
    ]);
    expect(sorted.map(([brand]) => brand)).toEqual(["Vox", "MANN-FILTER", "Wega", "Fram"]);
  });
});
