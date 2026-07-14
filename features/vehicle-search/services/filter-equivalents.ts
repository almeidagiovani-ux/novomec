import type { CategoriaFiltro, Equivalentes } from "../types/vehicle";

export type LegacyCrossReference = {
  marca: string;
  codigo_marca: string;
  categoria: string | null;
};

export function buildLegacyEquivalents(
  category: CategoriaFiltro,
  references: LegacyCrossReference[],
): Equivalentes {
  const equivalents: Equivalentes = {};

  for (const reference of references) {
    if (reference.categoria !== category) continue;
    if (!equivalents[reference.marca]) equivalents[reference.marca] = [];
    const codes = equivalents[reference.marca];
    if (codes && codes.length < 3 && !codes.includes(reference.codigo_marca)) {
      codes.push(reference.codigo_marca);
    }
  }

  return equivalents;
}
