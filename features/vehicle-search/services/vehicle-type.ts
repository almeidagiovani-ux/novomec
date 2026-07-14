import { normalizeCurationText } from "./curation-engine";

export type VehicleType = "leve" | "moto" | "pesado";

const VEHICLE_TYPE_KEYS = new Set([
  "CATEGORIA",
  "ESPECIE",
  "SEGMENTO",
  "TIPO",
  "TIPOVEICULO",
  "TIPO_VEICULO",
]);

const DISPLACEMENT_KEYS = new Set([
  "CILINDRADA",
  "CILINDRADAS",
  "CILINDRADACM3",
  "CYLINDERCAPACITY",
]);

function normalizedKey(value: string) {
  return normalizeCurationText(value).replace(/[^A-Z0-9_]/g, "");
}

function collectValues(raw: unknown, acceptedKeys: Set<string>, depth = 0): unknown[] {
  if (!raw || typeof raw !== "object" || depth > 3) return [];

  const values: unknown[] = [];
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (acceptedKeys.has(normalizedKey(key))) values.push(value);
    if (value && typeof value === "object") {
      values.push(...collectValues(value, acceptedKeys, depth + 1));
    }
  }
  return values;
}

export function classifyVehicleType(args: {
  raw: unknown;
  filterCodes?: Array<string | null | undefined>;
}): VehicleType {
  const explicitType = collectValues(args.raw, VEHICLE_TYPE_KEYS)
    .map((value) => normalizeCurationText(String(value ?? "")))
    .join(" ");

  if (/\b(?:MOTO|MOTOCICLO|MOTOCICLETA|CICLOMOTOR|TRICICLO|QUADRICICLO)\b/.test(explicitType)) {
    return "moto";
  }
  if (/\b(?:CAMINHAO|CAMINHAO TRATOR|ONIBUS|MICROONIBUS)\b/.test(explicitType)) {
    return "pesado";
  }

  const hasMotorcycleAirFilter = (args.filterCodes ?? []).some((code) =>
    /^ARM[\s/-]*\d/i.test(code?.trim() ?? ""),
  );
  return hasMotorcycleAirFilter ? "moto" : "leve";
}

export function inferEngineDisplacement(raw: unknown, vehicleType: VehicleType): string | null {
  if (vehicleType !== "moto") return null;

  for (const value of collectValues(raw, DISPLACEMENT_KEYS)) {
    const parsed = Number(String(value ?? "").replace(",", ".").replace(/[^0-9.]/g, ""));
    if (!Number.isFinite(parsed) || parsed < 30 || parsed > 3000) continue;
    const formatted = Number.isInteger(parsed) ? String(parsed) : String(parsed).replace(".", ",");
    return `${formatted} cc`;
  }
  return null;
}
