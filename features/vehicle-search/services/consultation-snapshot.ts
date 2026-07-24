import type { ConsultaVeiculo } from "../types/vehicle";

export const CONSULTATION_RESULT_VERSION = "consulta-v2";

export function consultationQuality(result: ConsultaVeiculo): number {
  const oil = result.lubrificantes?.oleo;
  const filters = Object.values(result.filtros?.filtros ?? {}).filter(
    (item) => Boolean(item?.codigo),
  ).length;

  return (
    (result.marca ? 5 : 0) +
    (result.modelo ? 5 : 0) +
    (result.motor ? 12 : 0) +
    (result.ano_modelo ? 4 : 0) +
    (oil?.viscosity ? 20 : 0) +
    (oil?.capacityL ? 20 : 0) +
    (oil?.certification ? 8 : 0) +
    filters * 6 +
    (result.curadoria.oleo.estado === "confirmado" ? 6 : 0) +
    (result.curadoria.filtros.estado === "confirmado" ? 6 : 0)
  );
}

export function parseConsultationSnapshot(value: string | null | undefined): ConsultaVeiculo | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as ConsultaVeiculo;
    return parsed?.placa && parsed?.curadoria ? parsed : null;
  } catch {
    return null;
  }
}

export function bestConsultation(
  previous: ConsultaVeiculo | null,
  current: ConsultaVeiculo,
): ConsultaVeiculo {
  return previous && consultationQuality(previous) > consultationQuality(current)
    ? previous
    : current;
}
