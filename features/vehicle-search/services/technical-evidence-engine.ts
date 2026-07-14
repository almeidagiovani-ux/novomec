import {
  compactCurationText,
  extractModelTokens,
  normalizeCurationText,
} from "./curation-engine";
import type { EstadoEvidenciaTecnica } from "../types/vehicle";

export type EvidenceVehicle = {
  make: string;
  makeAliases: string[];
  model: string;
  year: number;
  engine?: string | null;
};

export type EvidenceScope = {
  make: string;
  model: string;
  yearStart?: number | null;
  yearEnd?: number | null;
  engine?: string | null;
  official: boolean;
};

export type EvidenceApplicability = {
  state: EstadoEvidenciaTecnica;
  confidence: "alta" | "media" | "baixa";
  score: number;
  explanation: string;
};

function engineDisplacement(value: string | null | undefined): string | null {
  return normalizeCurationText(value).replace(",", ".").match(/\b\d\.\d\b/)?.[0] ?? null;
}

function engineValves(value: string | null | undefined): Set<string> {
  return new Set(normalizeCurationText(value).match(/\b(?:8|12|16|20|24|32)V\b/g) ?? []);
}

function engineCompatible(vehicle: string | null | undefined, evidence: string | null | undefined) {
  const vehicleDisplacement = engineDisplacement(vehicle);
  const evidenceDisplacement = engineDisplacement(evidence);
  if (
    vehicleDisplacement &&
    evidenceDisplacement &&
    vehicleDisplacement !== evidenceDisplacement
  ) {
    return false;
  }

  const vehicleValves = engineValves(vehicle);
  const evidenceValves = engineValves(evidence);
  return (
    vehicleValves.size === 0 ||
    evidenceValves.size === 0 ||
    Array.from(vehicleValves).some((item) => evidenceValves.has(item))
  );
}

export function evaluateEvidenceApplicability(
  vehicle: EvidenceVehicle,
  evidence: EvidenceScope,
): EvidenceApplicability | null {
  const acceptedMakes = new Set(
    [vehicle.make, ...vehicle.makeAliases].map((make) => compactCurationText(make)),
  );
  if (!acceptedMakes.has(compactCurationText(evidence.make))) return null;

  const modelTokens = extractModelTokens(vehicle.model, [vehicle.make, ...vehicle.makeAliases]);
  const primaryModelToken = modelTokens[0];
  if (!primaryModelToken || !normalizeCurationText(evidence.model).includes(primaryModelToken)) {
    return null;
  }
  if (!engineCompatible(vehicle.engine, evidence.engine)) return null;

  const hasRange = evidence.yearStart != null || evidence.yearEnd != null;
  const yearStart = evidence.yearStart ?? evidence.yearEnd ?? 0;
  const yearEnd = evidence.yearEnd ?? evidence.yearStart ?? 9999;
  const exactYear =
    vehicle.year > 0 && hasRange && vehicle.year >= yearStart && vehicle.year <= yearEnd;

  if (exactYear && evidence.official) {
    return {
      state: "fonte_oficial_compativel",
      confidence: "alta",
      score: 95,
      explanation: "Manual oficial cobre o ano e a motorizacao identificados.",
    };
  }

  if (exactYear && !evidence.official) {
    return {
      state: "aplicabilidade_pendente",
      confidence: "media",
      score: 65,
      explanation: "Documento do fabricante em acervo independente cobre o veiculo; confirme a edicao antes da troca.",
    };
  }

  const distance =
    vehicle.year > 0 && hasRange
      ? Math.min(Math.abs(vehicle.year - yearStart), Math.abs(vehicle.year - yearEnd))
      : Number.POSITIVE_INFINITY;
  if (evidence.official && distance <= 3) {
    return {
      state: "fonte_oficial_proxima",
      confidence: "media",
      score: 70,
      explanation: `Manual oficial de ano proximo (${yearStart === yearEnd ? yearStart : `${yearStart}-${yearEnd}`}); aplicabilidade ao ano ${vehicle.year} precisa de confirmacao.`,
    };
  }

  if (evidence.official && !hasRange) {
    return {
      state: "aplicabilidade_pendente",
      confidence: "baixa",
      score: 50,
      explanation: "Fonte oficial sem faixa de anos estruturada; requer revisao.",
    };
  }

  return null;
}
