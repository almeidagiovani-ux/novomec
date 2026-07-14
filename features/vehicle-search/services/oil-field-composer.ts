import {
  compactCurationText,
  extractModelTokens,
  normalizeCurationText,
} from "./curation-engine";

export type OilFields = {
  viscosity: string | null;
  capacityL: number | null;
  certification: string | null;
};

export type OilFieldCandidate = OilFields & {
  id: string;
  make: string;
  model: string;
  engine: string | null;
  yearStart: number | null;
  yearEnd: number | null;
  authority: string;
  sourceTitle: string;
};

type OilField = keyof OilFields;

function displacement(value: string | null | undefined): string | null {
  return normalizeCurationText(value).replace(",", ".").match(/\b\d\.\d\b/)?.[0] ?? null;
}

function valves(value: string | null | undefined): Set<string> {
  return new Set(normalizeCurationText(value).match(/\b(?:8|12|16|20|24|32)V\b/g) ?? []);
}

function engineCompatible(vehicle: string | null | undefined, candidate: string | null | undefined) {
  const vehicleDisplacement = displacement(vehicle);
  const candidateDisplacement = displacement(candidate);
  if (vehicleDisplacement && candidateDisplacement && vehicleDisplacement !== candidateDisplacement) {
    return false;
  }

  const vehicleValves = valves(vehicle);
  const candidateValves = valves(candidate);
  return (
    vehicleValves.size === 0 ||
    candidateValves.size === 0 ||
    Array.from(vehicleValves).some((value) => candidateValves.has(value))
  );
}

function yearDistance(year: number, candidate: OilFieldCandidate): number {
  if (!year || (candidate.yearStart == null && candidate.yearEnd == null)) return 6;
  const start = candidate.yearStart ?? candidate.yearEnd ?? year;
  const end = candidate.yearEnd ?? candidate.yearStart ?? year;
  if (year >= start && year <= end) return 0;
  return Math.min(Math.abs(year - start), Math.abs(year - end));
}

function authorityScore(authority: string) {
  if (authority === "manual_oem") return 5;
  if (authority === "fabricante_veiculo") return 4;
  if (authority === "fabricante_lubrificante") return 3;
  if (authority === "provedor_comercial") return 2;
  return 1;
}

export function isTechnicalCertification(value: string | null | undefined): boolean {
  return /\b(?:API|ACEA|ILSAC|DEXOS|VW\s*\d|MB\s*\d|RN\s*\d|PSA\s+[A-Z0-9]|FORD\s+[A-Z0-9])/i.test(
    value ?? "",
  );
}

function normalizedField(field: OilField, value: string | number) {
  if (field === "capacityL") return Number(value).toFixed(1);
  return compactCurationText(String(value));
}

export function completeOilFields(args: {
  make: string;
  makeAliases: string[];
  model: string;
  year: number;
  engine: string | null | undefined;
  base: OilFields;
  candidates: OilFieldCandidate[];
}): { value: OilFields; supplemented: OilField[]; sources: string[] } {
  const acceptedMakes = new Set(
    [args.make, ...args.makeAliases].map((make) => compactCurationText(make)),
  );
  const primaryModelToken = extractModelTokens(args.model, [args.make, ...args.makeAliases])[0];
  const compatible = args.candidates
    .filter((candidate) => acceptedMakes.has(compactCurationText(candidate.make)))
    .filter(
      (candidate) =>
        primaryModelToken && normalizeCurationText(candidate.model).includes(primaryModelToken),
    )
    .filter((candidate) => engineCompatible(args.engine, candidate.engine))
    .map((candidate) => ({ candidate, distance: yearDistance(args.year, candidate) }))
    .filter(({ distance }) => distance <= 6)
    .sort(
      (left, right) =>
        left.distance - right.distance ||
        authorityScore(right.candidate.authority) - authorityScore(left.candidate.authority),
    );

  const value = { ...args.base };
  const supplemented: OilField[] = [];
  const sources = new Set<string>();

  for (const field of ["viscosity", "capacityL", "certification"] as const) {
    if (value[field] != null && value[field] !== "") continue;
    const available = compatible.filter(({ candidate }) => {
      const fieldValue = candidate[field];
      if (fieldValue == null || fieldValue === "") return false;
      return field !== "certification" || isTechnicalCertification(String(fieldValue));
    });
    const best = available[0];
    if (!best) continue;

    const sameRank = available.filter(
      (entry) =>
        entry.distance === best.distance &&
        authorityScore(entry.candidate.authority) === authorityScore(best.candidate.authority),
    );
    const signatures = new Set(
      sameRank.map(({ candidate }) => normalizedField(field, candidate[field] as string | number)),
    );
    if (signatures.size !== 1) continue;

    (value as Record<OilField, string | number | null>)[field] = best.candidate[field];
    supplemented.push(field);
    for (const entry of sameRank) sources.add(entry.candidate.sourceTitle);
  }

  return { value, supplemented, sources: Array.from(sources) };
}
