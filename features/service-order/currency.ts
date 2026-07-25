export const MAX_CURRENCY_CENTS = 100_000_000;

export function formatCurrencyInput(cents: number): string {
  const safeCents = Number.isInteger(cents) ? Math.max(0, cents) : 0;
  const value = new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safeCents / 100);
  return `R$ ${value}`;
}

export function currencyInputToCents(value: string): number | null {
  const digits = value.replace(/\D/g, "");
  if (!digits) return null;
  const cents = Number(digits);
  return Number.isSafeInteger(cents) ? cents : null;
}
