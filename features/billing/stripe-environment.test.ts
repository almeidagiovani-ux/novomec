import { describe, expect, it } from "vitest";

import {
  parseStripeMode,
  stripeKeyMatchesMode,
  stripeResourceMatchesMode,
} from "./stripe-environment";

describe("Stripe environment isolation", () => {
  it("defaults to test and rejects unknown modes", () => {
    expect(parseStripeMode(undefined)).toBe("test");
    expect(parseStripeMode(" LIVE ")).toBe("live");
    expect(() => parseStripeMode("production")).toThrow(
      "stripe_mode_invalid",
    );
  });

  it("accepts only keys from the configured mode", () => {
    expect(stripeKeyMatchesMode("sk_test_example", "test")).toBe(true);
    expect(stripeKeyMatchesMode("rk_test_example", "test")).toBe(true);
    expect(stripeKeyMatchesMode("sk_live_example", "test")).toBe(false);
    expect(stripeKeyMatchesMode("sk_live_example", "live")).toBe(true);
    expect(stripeKeyMatchesMode("rk_live_example", "live")).toBe(true);
    expect(stripeKeyMatchesMode("sk_test_example", "live")).toBe(false);
  });

  it("accepts resources only from the configured mode", () => {
    expect(stripeResourceMatchesMode(false, "test")).toBe(true);
    expect(stripeResourceMatchesMode(true, "test")).toBe(false);
    expect(stripeResourceMatchesMode(true, "live")).toBe(true);
    expect(stripeResourceMatchesMode(false, "live")).toBe(false);
  });
});
