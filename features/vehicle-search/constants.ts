import type { CategoriaFiltro } from "./types/vehicle";

export const BRAND_DISPLAY: Record<string, string> = {
  WEGA: "Wega",
  FRAM: "Fram",
  MANN: "Mann-Filter",
  MAHLE: "Mahle",
  VOX: "Vox",
  BOSCH: "Bosch",
  FLEETGUARD: "Fleetguard",
  BALDWIN: "Baldwin",
  DONALDSON: "Donaldson",
  "FILTROS BRASIL": "Filtros Brasil",
  AUTHOMIX: "Authomix",
  TURBO: "Turbo",
  MOTORFIX: "Motorfix",
  PURFLUX: "Purflux",
  "METAL LEVE": "Metal Leve",
  WIX: "Wix",
  DELPHI: "Delphi",
  HENGST: "Hengst",
  KNECHT: "Knecht",
  JAPANPARTS: "Japanparts",
};

export const FILTER_CATEGORIES: Array<{
  key: CategoriaFiltro;
  label: string;
}> = [
  { key: "ar_cabine", label: "Filtro de Ar Cabine" },
  { key: "ar_motor", label: "Filtro de Ar Motor" },
  { key: "oleo", label: "Filtro de Oleo" },
  { key: "combustivel", label: "Filtro de Combustivel" },
  { key: "combustivel2", label: "2o Filtro Combustivel" },
  { key: "transmissao", label: "Filtro de Transmissao" },
  { key: "cambio_auto", label: "Filtro de Cambio Automatico" },
];

export function formatBrand(brand: string): string {
  return BRAND_DISPLAY[brand.toUpperCase()] ?? brand;
}
