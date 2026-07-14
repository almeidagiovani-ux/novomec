import type { FiltrosPorCategoria } from "../types/vehicle";

export type LegacyFilterColumns = {
  FiltroArCabine: string | null;
  FiltroAr1: string | null;
  FiltroLub1: string | null;
  FiltroComb1: string | null;
  FiltroComb2: string | null;
  FiltroTransmissao: string | null;
  FiltroCambioAuto: string | null;
};

export function mapLegacyFilterColumns(row: LegacyFilterColumns): FiltrosPorCategoria {
  return {
    ar_cabine: row.FiltroArCabine ? { codigo: row.FiltroArCabine } : null,
    ar_motor: row.FiltroAr1 ? { codigo: row.FiltroAr1 } : null,
    oleo: row.FiltroLub1
      ? {
          codigo: row.FiltroLub1,
          alternativas_catalogo: row.FiltroComb1 ? [row.FiltroComb1] : null,
        }
      : null,
    combustivel: row.FiltroComb2 ? { codigo: row.FiltroComb2 } : null,
    combustivel2: null,
    transmissao: row.FiltroTransmissao ? { codigo: row.FiltroTransmissao } : null,
    cambio_auto: row.FiltroCambioAuto ? { codigo: row.FiltroCambioAuto } : null,
  };
}
