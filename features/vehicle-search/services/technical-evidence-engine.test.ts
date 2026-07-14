import { describe, expect, it } from "vitest";

import { evaluateEvidenceApplicability } from "./technical-evidence-engine";

const evidence = {
  make: "GENERAL MOTORS",
  model: "ZAFIRA",
  yearStart: 2008,
  yearEnd: 2008,
  engine: "2.0 8V e 16V",
  official: true,
};

describe("technical evidence applicability", () => {
  it("classifies an official manual for the same year as compatible", () => {
    expect(
      evaluateEvidenceApplicability(
        {
          make: "CHEVROLET",
          makeAliases: ["GENERAL MOTORS", "GM"],
          model: "GM/ZAFIRA ELITE",
          year: 2008,
          engine: "2.0 16V",
        },
        evidence,
      )?.state,
    ).toBe("fonte_oficial_compativel");
  });

  it("keeps a nearby official manual pending for an older vehicle", () => {
    const result = evaluateEvidenceApplicability(
      {
        make: "CHEVROLET",
        makeAliases: ["GENERAL MOTORS", "GM"],
        model: "GM/ZAFIRA ELITE",
        year: 2005,
        engine: "2.0 8V e 16V",
      },
      evidence,
    );
    expect(result?.state).toBe("fonte_oficial_proxima");
    expect(result?.confidence).toBe("media");
  });

  it("rejects a contradictory engine", () => {
    expect(
      evaluateEvidenceApplicability(
        {
          make: "CHEVROLET",
          makeAliases: ["GENERAL MOTORS"],
          model: "ZAFIRA",
          year: 2008,
          engine: "1.0 8V",
        },
        evidence,
      ),
    ).toBeNull();
  });

  it("keeps a compatible manufacturer document from an independent archive as pending", () => {
    const result = evaluateEvidenceApplicability(
      {
        make: "CHEVROLET",
        makeAliases: ["GENERAL MOTORS"],
        model: "CORSA WIND",
        year: 1999,
        engine: "1.0 EFI",
      },
      {
        make: "GENERAL MOTORS",
        model: "CORSA",
        yearStart: 1996,
        yearEnd: 1999,
        engine: "1.0 MPFI",
        official: false,
      },
    );
    expect(result?.state).toBe("aplicabilidade_pendente");
    expect(result?.confidence).toBe("media");
  });
});
