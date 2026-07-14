import { describe, expect, it } from "vitest";

import {
  curateCandidates,
  type CurationCandidate,
  type VehicleFingerprint,
} from "./curation-engine";

type FilterSet = { oil: string; fuel: string };

const source = {
  nome: "catalogo local de filtros",
  versao: "qa-1",
  revisado_em: "2026-07-14",
  verificado: true,
};

function filterCandidate(
  id: string,
  searchableText: string,
  value: FilterSet,
  overrides: Partial<CurationCandidate<FilterSet>> = {},
): CurationCandidate<FilterSet> {
  return {
    id,
    make: "GENERAL MOTORS",
    model: "ZAFIRA",
    searchableText,
    yearStart: 2001,
    yearEnd: 2006,
    engine: "2.0 8V e 16V",
    source,
    authority: 5,
    signature: JSON.stringify(value),
    value,
    ...overrides,
  };
}

const zafira: VehicleFingerprint = {
  make: "CHEVROLET",
  makeAliases: ["GM", "GENERAL MOTORS"],
  model: "GM/ZAFIRA ELITE",
  year: 2005,
  engine: null,
};

describe("deterministic curation engine", () => {
  it("selects the application whose variant and year match", () => {
    const selection = curateCandidates(zafira, [
      filterCandidate(
        "flexpower",
        "ZAFIRA FLEXPOWER",
        { oil: "PSL619", fuel: "GI06/7" },
        { yearStart: 2004, yearEnd: 2012, engine: "2.0 8V" },
      ),
      filterCandidate("elite", "ZAFIRA ELEGANCE ELITE MPFI SFI", {
        oil: "PSL619",
        fuel: "GI04/7",
      }),
    ]);

    expect(selection.decision.estado).toBe("confirmado");
    expect(selection.selected?.id).toBe("elite");
    expect(selection.selected?.value.fuel).toBe("GI04/7");
  });

  it("blocks an ambiguous application instead of choosing silently", () => {
    const selection = curateCandidates(
      { ...zafira, model: "GM/ZAFIRA" },
      [
        filterCandidate("first", "ZAFIRA FLEXPOWER", { oil: "PSL619", fuel: "GI06/7" }),
        filterCandidate("second", "ZAFIRA ELITE", { oil: "PSL619", fuel: "GI04/7" }),
      ],
    );

    expect(selection.selected).toBeNull();
    expect(selection.decision.estado).toBe("conflito");
    expect(selection.decision.conflitos).toHaveLength(1);
  });

  it("rejects applications outside the vehicle year", () => {
    const selection = curateCandidates(zafira, [
      filterCandidate("newer", "ZAFIRA ELITE", { oil: "X1", fuel: "Y1" }, {
        yearStart: 2010,
        yearEnd: 2012,
      }),
    ]);

    expect(selection.decision.estado).toBe("indisponivel");
  });

  it("rejects a contradictory engine", () => {
    const selection = curateCandidates(
      { ...zafira, engine: "1.0 8V" },
      [filterCandidate("two-liter", "ZAFIRA ELITE", { oil: "X1", fuel: "Y1" })],
    );

    expect(selection.decision.estado).toBe("indisponivel");
  });

  it("does not confuse a model name with a substring of another model", () => {
    const vehicle: VehicleFingerprint = {
      make: "VOLKSWAGEN",
      makeAliases: ["VW"],
      model: "VW/FOX 1.6",
      year: 2004,
      engine: "1.6",
    };
    const candidates = [
      filterCandidate("fox", "FOX 1.6", { oil: "PSL560", fuel: "TM2" }, {
        make: "VOLKSWAGEN",
        model: "FOX",
        yearStart: 2003,
        yearEnd: 2010,
        engine: "1.6 8V",
      }),
      filterCandidate("spacefox", "SPACEFOX 1.6", { oil: "PSL560", fuel: "TM2" }, {
        make: "VOLKSWAGEN",
        model: "SPACEFOX",
        yearStart: 2003,
        yearEnd: 2010,
        engine: "1.6 8V",
      }),
    ];

    const selection = curateCandidates(vehicle, candidates);

    expect(selection.selected?.id).toBe("fox");
    expect(selection.contenders.map((candidate) => candidate.id)).not.toContain("spacefox");
  });

  it("never confirms an unverified source", () => {
    const selection = curateCandidates(zafira, [
      filterCandidate("unverified", "ZAFIRA ELITE", { oil: "X1", fuel: "Y1" }, {
        source: { ...source, verificado: false },
      }),
    ]);

    expect(selection.selected?.id).toBe("unverified");
    expect(selection.decision.estado).toBe("requer_validacao");
  });

  it("is deterministic regardless of candidate input order", () => {
    const candidates = [
      filterCandidate("b", "ZAFIRA ELITE", { oil: "PSL619", fuel: "GI04/7" }),
      filterCandidate("a", "ZAFIRA ELITE", { oil: "PSL619", fuel: "GI04/7" }),
    ];

    const first = curateCandidates(zafira, candidates);
    const second = curateCandidates(zafira, [...candidates].reverse());
    expect(first.selected?.id).toBe("a");
    expect(second.selected?.id).toBe("a");
  });
});
