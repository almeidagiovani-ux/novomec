import { normalizeCurationText } from "./curation-engine";

const PRESENTATION_NOISE = new Set([
  "CLASSIC",
  "HATCH",
  "JOY",
  "PICKUP",
  "SEDAN",
  "SEDA",
  "SUPER",
  "WAGON",
]);

export function sanitizeEngineLabel(
  engine: string | null | undefined,
  make: string | null | undefined,
  model: string | null | undefined,
): string | null {
  const normalized = normalizeCurationText(engine);
  if (!normalized) return null;

  const identityTokens = new Set(
    normalizeCurationText(`${make ?? ""} ${model ?? ""}`)
      .replace(/[.,/-]/g, " ")
      .split(/\s+/)
      .filter((token) => /^[A-Z]{2,}$/.test(token)),
  );
  for (const token of ["MOTOR", "MOTORIZACAO", "MARCA", "MODELO", "VERSAO"]) {
    identityTokens.add(token);
  }

  let tokens = normalized
    .replace(/[/-]/g, " ")
    .split(/\s+/)
    .filter(
      (token) =>
        token &&
        !identityTokens.has(token) &&
        !PRESENTATION_NOISE.has(token) &&
        !/^MILLENI/.test(token) &&
        !/^\dP$/.test(token) &&
        token !== "PORTA" &&
        token !== "PORTAS",
    );

  if (tokens.includes("MPFI")) {
    tokens = tokens.filter((token) => token !== "EFI");
  } else if (tokens.includes("EFI")) {
    tokens = tokens.filter((token) => token !== "MPF");
  }

  const cleaned = tokens
    .join(" ")
    .replace(/\s+E\s+/g, " e ")
    .trim();

  return cleaned || null;
}

export function inferEngineFromModel(model: string | null | undefined): string | null {
  const normalized = normalizeCurationText(model);
  const displacement = normalized.match(/\b\d\.\d\b/)?.[0];
  if (!displacement) return null;
  const valveCount = normalized.match(/\b(?:8|12|16|20|24|32)V\b/)?.[0];
  return [displacement, valveCount].filter(Boolean).join(" ");
}

export function preferDetailedEngine(
  identified: string | null | undefined,
  compatibleCatalog: string | null | undefined,
): string | null {
  if (!identified) return compatibleCatalog ?? null;
  if (!compatibleCatalog) return identified;
  const identifiedNormalized = normalizeCurationText(identified).replace(",", ".");
  const catalogNormalized = normalizeCurationText(compatibleCatalog).replace(",", ".");
  const identifiedDisplacement = identifiedNormalized.match(/\b\d\.\d\b/)?.[0];
  const catalogDisplacement = catalogNormalized.match(/\b\d\.\d\b/)?.[0];
  if (
    identifiedDisplacement &&
    catalogDisplacement &&
    identifiedDisplacement !== catalogDisplacement
  ) {
    return identified;
  }
  const identifiedValves = identifiedNormalized.match(/\b(?:8|12|16|20|24|32)V\b/g) ?? [];
  const catalogValves = catalogNormalized.match(/\b(?:8|12|16|20|24|32)V\b/g) ?? [];
  return identifiedValves.length === 0 && new Set(catalogValves).size === 1
    ? compatibleCatalog
    : identified;
}
