import type {
  ConfiancaCuradoria,
  DecisaoCuradoria,
  EstadoCuradoria,
  FonteCuradoria,
} from "../types/vehicle";

export type VehicleFingerprint = {
  make: string;
  makeAliases?: string[];
  model: string;
  year: number;
  engine?: string | null;
};

export type CurationCandidate<T> = {
  id: string;
  make: string;
  model: string;
  searchableText?: string | null;
  yearStart?: number | null;
  yearEnd?: number | null;
  engine?: string | null;
  source: FonteCuradoria;
  authority?: number;
  confirmationEligible?: boolean;
  signature: string;
  value: T;
};

export type RankedCandidate<T> = CurationCandidate<T> & {
  reasons: string[];
  score: number;
};

export type CurationSelection<T> = {
  decision: DecisaoCuradoria;
  selected: RankedCandidate<T> | null;
  contenders: RankedCandidate<T>[];
};

type CurateOptions<T> = {
  conflictWindow?: number;
  minimumScore?: number;
  compareConflicts?: (left: T, right: T) => string[];
};

const MAKE_GROUPS = [
  ["CHEVROLET", "GM", "GENERALMOTORS"],
  ["VOLKSWAGEN", "VW"],
  ["MERCEDES", "MERCEDESBENZ"],
  ["KIA", "KIAMOTORS"],
];

const MODEL_NOISE = new Set([
  "AUTOMOVEL",
  "CARRO",
  "CHEVROLET",
  "DIESEL",
  "FIAT",
  "FLEX",
  "FORD",
  "GASOLINA",
  "GENERAL",
  "GM",
  "MOTORS",
  "NACIONAL",
  "VEICULO",
  "VOLKSWAGEN",
  "VW",
]);

export function normalizeCurationText(value: string | null | undefined): string {
  return String(value ?? "")
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Z0-9.,/\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function compactCurationText(value: string | null | undefined): string {
  return normalizeCurationText(value).replace(/[^A-Z0-9]/g, "");
}

function canonicalMake(value: string): string {
  const compact = compactCurationText(value);
  const group = MAKE_GROUPS.find((items) => items.includes(compact));
  return group?.[0] ?? compact;
}

export function extractModelTokens(value: string, makeAliases: string[] = []): string[] {
  const makeTokens = new Set(
    makeAliases.flatMap((make) => normalizeCurationText(make).split(/\s+/)).filter(Boolean),
  );

  return Array.from(
    new Set(
      normalizeCurationText(value)
        .replace(/[.,/-]/g, " ")
        .split(/\s+/)
        .filter(
          (token) =>
            token.length >= 2 &&
            !/^\d{4}$/.test(token) &&
            !MODEL_NOISE.has(token) &&
            !makeTokens.has(token),
        ),
    ),
  );
}

function displacement(value: string | null | undefined): string | null {
  const normalized = normalizeCurationText(value).replace(",", ".");
  return normalized.match(/\b\d\.\d\b/)?.[0] ?? null;
}

function valves(value: string | null | undefined): Set<string> {
  return new Set(normalizeCurationText(value).match(/\b(?:8|12|16|20|24|32)V\b/g) ?? []);
}

function confidenceFor(score: number): ConfiancaCuradoria {
  if (score >= 90) return "alta";
  if (score >= 78) return "media";
  return "baixa";
}

function stateFor(
  score: number,
  verified: boolean,
  confirmationEligible: boolean,
): EstadoCuradoria {
  if (!verified) return "requer_validacao";
  return score >= 90 && confirmationEligible ? "confirmado" : "recomendado";
}

function rankCandidate<T>(
  vehicle: VehicleFingerprint,
  candidate: CurationCandidate<T>,
): RankedCandidate<T> | null {
  const aliases = [vehicle.make, ...(vehicle.makeAliases ?? [])];
  const acceptedMakes = new Set(aliases.map(canonicalMake));
  if (!acceptedMakes.has(canonicalMake(candidate.make))) return null;

  const modelTokens = extractModelTokens(vehicle.model, aliases);
  if (modelTokens.length === 0) return null;
  const primaryModelToken = modelTokens[0];
  if (!primaryModelToken) return null;

  const candidateText = normalizeCurationText(
    `${candidate.model} ${candidate.searchableText ?? ""}`,
  );
  const candidateTokens = new Set(
    candidateText
      .replace(/[.,/-]/g, " ")
      .split(/\s+/)
      .filter(Boolean),
  );
  const matchedTokenSet = new Set(
    modelTokens.filter((token) => candidateTokens.has(token)),
  );
  // Catalogs sometimes join identifiers such as "CG 125" into "CG125".
  // Match those complete identifiers without treating FOX as part of SPACEFOX.
  for (let start = 0; start < modelTokens.length; start += 1) {
    for (let size = 2; size <= 3 && start + size <= modelTokens.length; size += 1) {
      const group = modelTokens.slice(start, start + size);
      if (candidateTokens.has(group.join(""))) {
        group.forEach((token) => matchedTokenSet.add(token));
      }
    }
  }
  const matchedTokens = modelTokens.filter((token) => matchedTokenSet.has(token));
  if (!matchedTokens.includes(primaryModelToken)) return null;

  const coverage = matchedTokens.length / modelTokens.length;
  let score = 40 + coverage * 25;
  const reasons = [`modelo ${Math.round(coverage * 100)}% compativel`];

  if (vehicle.year > 0) {
    const startsAfterVehicle = candidate.yearStart != null && candidate.yearStart > vehicle.year;
    const endsBeforeVehicle = candidate.yearEnd != null && candidate.yearEnd < vehicle.year;
    if (startsAfterVehicle || endsBeforeVehicle) return null;

    if (candidate.yearStart != null || candidate.yearEnd != null) {
      score += 20;
      reasons.push("ano dentro da aplicacao");
    } else {
      score += 6;
      reasons.push("aplicacao sem faixa de ano");
    }
  } else {
    reasons.push("ano do veiculo ausente");
  }

  const vehicleDisplacement = displacement(vehicle.engine);
  const candidateDisplacement = displacement(candidate.engine);
  if (
    vehicleDisplacement &&
    candidateDisplacement &&
    vehicleDisplacement !== candidateDisplacement
  ) {
    return null;
  }

  const vehicleValves = valves(vehicle.engine);
  const candidateValves = valves(candidate.engine);
  if (
    vehicleValves.size > 0 &&
    candidateValves.size > 0 &&
    !Array.from(vehicleValves).some((item) => candidateValves.has(item))
  ) {
    return null;
  }

  if (vehicleDisplacement && candidateDisplacement) {
    score += 7;
    reasons.push("cilindrada compativel");
  }
  if (
    vehicleValves.size > 0 &&
    candidateValves.size > 0 &&
    Array.from(vehicleValves).some((item) => candidateValves.has(item))
  ) {
    score += 3;
    reasons.push("configuracao de valvulas compativel");
  }

  score += Math.max(0, Math.min(candidate.authority ?? 0, 5));

  return {
    ...candidate,
    reasons,
    score: Math.min(100, Math.round(score)),
  };
}

function emptyDecision(
  state: EstadoCuradoria,
  reasons: string[],
  conflicts: string[] = [],
): DecisaoCuradoria {
  return {
    estado: state,
    confianca: "baixa",
    pontuacao: null,
    motivos: reasons,
    fontes: [],
    conflitos: conflicts,
  };
}

export function curateCandidates<T>(
  vehicle: VehicleFingerprint,
  candidates: CurationCandidate<T>[],
  options: CurateOptions<T> = {},
): CurationSelection<T> {
  if (!vehicle.make.trim() || !vehicle.model.trim() || vehicle.year <= 0) {
    return {
      selected: null,
      contenders: [],
      decision: emptyDecision("requer_validacao", [
        "marca, modelo e ano sao obrigatorios para uma recomendacao tecnica",
      ]),
    };
  }

  const minimumScore = options.minimumScore ?? 75;
  const conflictWindow = options.conflictWindow ?? 5;
  const ranked = candidates
    .map((candidate) => rankCandidate(vehicle, candidate))
    .filter((candidate): candidate is RankedCandidate<T> => candidate !== null)
    .filter((candidate) => candidate.score >= minimumScore)
    .sort(
      (left, right) =>
        right.score - left.score ||
        Number(right.source.verificado) - Number(left.source.verificado) ||
        left.id.localeCompare(right.id),
    );

  const selected = ranked[0];
  if (!selected) {
    return {
      selected: null,
      contenders: [],
      decision: emptyDecision("indisponivel", [
        "nenhuma fonte atingiu os criterios minimos de compatibilidade",
      ]),
    };
  }

  const closeCandidates = ranked.slice(1).filter(
    (candidate) =>
      selected.score - candidate.score <= conflictWindow &&
      Math.abs((selected.authority ?? 0) - (candidate.authority ?? 0)) <= 1,
  );
  const conflicts = closeCandidates.flatMap((candidate) => {
    const differences = options.compareConflicts
      ? options.compareConflicts(selected.value, candidate.value)
      : selected.signature === candidate.signature
        ? []
        : ["fontes compativeis retornaram especificacoes diferentes"];
    return differences.map(
      (difference) => `${selected.source.nome} x ${candidate.source.nome}: ${difference}`,
    );
  });

  if (conflicts.length > 0) {
    return {
      selected: null,
      contenders: [selected, ...closeCandidates],
      decision: {
        ...emptyDecision("conflito", [
          "duas ou mais fontes equivalentes divergem; nenhuma foi escolhida automaticamente",
        ], conflicts),
        fontes: [selected, ...closeCandidates].map((candidate) => candidate.source),
      },
    };
  }

  const state = stateFor(
    selected.score,
    selected.source.verificado,
    selected.confirmationEligible !== false,
  );
  return {
    selected,
    contenders: [selected, ...closeCandidates],
    decision: {
      estado: state,
      confianca: confidenceFor(selected.score),
      pontuacao: selected.score,
      motivos: selected.reasons,
      fontes: [selected.source],
      conflitos: [],
    },
  };
}
