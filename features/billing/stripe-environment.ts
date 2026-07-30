export type StripeMode = "test" | "live";

export function parseStripeMode(value: string | undefined): StripeMode {
  const mode = value?.trim().toLowerCase() || "test";
  if (mode !== "test" && mode !== "live") {
    throw new Error("stripe_mode_invalid");
  }
  return mode;
}

export function stripeKeyMatchesMode(
  secretKey: string,
  mode: StripeMode,
): boolean {
  const pattern = mode === "live" ? /^(sk|rk)_live_/ : /^(sk|rk)_test_/;
  return pattern.test(secretKey);
}

export function stripeResourceMatchesMode(
  resourceLivemode: boolean,
  mode: StripeMode,
): boolean {
  return resourceLivemode === (mode === "live");
}
