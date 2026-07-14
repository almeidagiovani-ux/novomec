import { z } from "zod";

/**
 * Validação de placa — portada de src/placa.js (regras oficiais BR).
 * Convivem os formatos antigo (LLLNNNN) e Mercosul (LLLNLNN); nenhum formato
 * válido pode ser rejeitado.
 */

export const RE_ANTIGA = /^[A-Z]{3}[0-9]{4}$/; // ABC1234
export const RE_MERCOSUL = /^[A-Z]{3}[0-9][A-Z][0-9]{2}$/; // ABC1D23

export type FormatoPlaca = "antiga" | "mercosul";

/** Uppercase, remove separadores e limita a 7 caracteres. */
export function normalizarPlaca(input: string): string {
  return String(input ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 7);
}

export function detectarFormato(placa: string): FormatoPlaca | null {
  if (RE_MERCOSUL.test(placa)) return "mercosul";
  if (RE_ANTIGA.test(placa)) return "antiga";
  return null;
}

export function placaValida(input: string): boolean {
  return detectarFormato(normalizarPlaca(input)) !== null;
}

/** Exibição: "ABC 1D23" / "ABC 1234". */
export function formatarPlaca(input: string): string {
  const placa = normalizarPlaca(input);
  if (placa.length !== 7) return placa;
  return `${placa.slice(0, 3)} ${placa.slice(3)}`;
}

export const MSG_TAMANHO = "A placa deve ter 7 caracteres.";
export const MSG_FORMATO =
  "Formato inválido. Use ABC1234 (antiga) ou ABC1D23 (Mercosul).";

export const placaSchema = z
  .string()
  .transform(normalizarPlaca)
  .refine((v) => v.length === 7, { message: MSG_TAMANHO })
  .refine((v) => detectarFormato(v) !== null, { message: MSG_FORMATO });

export const searchVehicleSchema = z.object({
  placa: placaSchema,
});

export type SearchVehicleInput = z.input<typeof searchVehicleSchema>;
export type SearchVehicleValues = z.output<typeof searchVehicleSchema>;
