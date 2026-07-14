import { describe, expect, it } from "vitest";

import {
  inferEngineFromModel,
  preferDetailedEngine,
  sanitizeEngineLabel,
} from "./vehicle-identity";

describe("vehicle identity presentation", () => {
  it("removes repeated make and model from the engine field", () => {
    expect(
      sanitizeEngineLabel(
        "CHEVROLET GM/ZAFIRA ELITE MOTOR 2.0 8V E 16V",
        "CHEVROLET",
        "GM/ZAFIRA ELITE",
      ),
    ).toBe("2.0 8V e 16V");
  });

  it("keeps an already clean engine label", () => {
    expect(sanitizeEngineLabel("2.0 16V", "CHEVROLET", "ZAFIRA")).toBe("2.0 16V");
  });

  it("removes trim and body style from a noisy engine label", () => {
    expect(
      sanitizeEngineLabel(
        "1.0 MPF MILLENIUMI EFI 4P",
        "CHEVROLET",
        "CORSA WIND",
      ),
    ).toBe("1.0 EFI");
  });

  it("uses the displacement present in the model when the provider omits the engine", () => {
    expect(inferEngineFromModel("VW/FOX 1.6")).toBe("1.6");
    expect(inferEngineFromModel("HONDA/FIT LXL")).toBeNull();
  });

  it("adds a shared valve count without replacing a more precise provider value", () => {
    expect(preferDetailedEngine("1.6", "1.6 8V")).toBe("1.6 8V");
    expect(preferDetailedEngine("2.0 8V", "2.0 8V e 16V")).toBe("2.0 8V");
  });
});
