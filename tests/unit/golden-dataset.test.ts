// @vitest-environment node

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { curateCandidates } from "@/features/vehicle-search/services/curation-engine";

type GoldenCase = {
  caseId: string;
  vehicle: { make: string; model: string; year: number; engine: string };
  expected: { viscosity: string; capacityLiters: number; specification: string };
  source: { name: string; version: string; reviewedAt: string };
};

describe("approved synthetic automotive golden dataset", () => {
  const cases = JSON.parse(
    readFileSync(
      resolve(process.cwd(), "tests/fixtures/golden/automotive-recommendations.json"),
      "utf8",
    ),
  ) as GoldenCase[];

  it.each(cases)("curates $caseId without changing its approved values", (golden) => {
    const selection = curateCandidates(golden.vehicle, [
      {
        id: golden.caseId,
        make: golden.vehicle.make,
        model: golden.vehicle.model,
        yearStart: golden.vehicle.year,
        yearEnd: golden.vehicle.year,
        engine: golden.vehicle.engine,
        source: {
          nome: golden.source.name,
          versao: golden.source.version,
          revisado_em: golden.source.reviewedAt,
          verificado: true,
        },
        authority: 5,
        signature: JSON.stringify(golden.expected),
        value: golden.expected,
      },
    ]);

    expect(selection.decision.estado).toBe("confirmado");
    expect(selection.selected?.value).toEqual(golden.expected);
  });
});

