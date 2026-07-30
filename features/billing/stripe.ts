import "server-only";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import Stripe from "stripe";

import {
  parseStripeMode,
  stripeKeyMatchesMode,
  type StripeMode,
} from "./stripe-environment";

export const STRIPE_API_VERSION = "2026-06-24.dahlia" as const;
export const NOVOMEC_PLAN = {
  name: "Novomec Essencial",
  currency: "brl",
  unitAmount: 12_700,
  interval: "month",
} as const;

export type StripeConfiguration = {
  secretKey: string;
  webhookSecret: string | null;
  productId: string;
  priceId: string;
  appUrl: string;
  mode: StripeMode;
  livemode: boolean;
};

function applicationUrl(mode: StripeMode): string {
  const configuredPublic = process.env.NOVOMEC_PUBLIC_URL?.trim();
  if (configuredPublic && /^https:\/\/[^/]+/.test(configuredPublic)) {
    return configuredPublic.replace(/\/$/, "");
  }

  try {
    const tunnelUrl = readFileSync(
      resolve(process.cwd(), ".tmp", "novomec-runtime", "public-url.txt"),
      "utf8",
    ).trim();
    if (/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(tunnelUrl)) {
      return tunnelUrl;
    }
  } catch {
    // Checkout can still be validated locally before a tunnel is started.
  }

  const configuredApp = process.env.APP_URL?.trim();
  if (
    configuredApp &&
    (mode === "test"
      ? /^https?:\/\/[^/]+/.test(configuredApp)
      : /^https:\/\/[^/]+/.test(configuredApp))
  ) {
    return configuredApp.replace(/\/$/, "");
  }
  if (mode === "test") return "http://localhost:3000";
  throw new Error("app_url_invalid");
}

export function stripeConfiguration(): StripeConfiguration {
  const mode = parseStripeMode(process.env.STRIPE_MODE);
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  const productId = process.env.STRIPE_PRODUCT_ID?.trim() ?? "";
  const priceId = process.env.STRIPE_PRICE_ID?.trim() ?? "";
  if (!stripeKeyMatchesMode(secretKey, mode)) {
    throw new Error(`stripe_${mode}_secret_required`);
  }
  if (!/^prod_[A-Za-z0-9]+$/.test(productId)) throw new Error("stripe_product_missing");
  if (!/^price_[A-Za-z0-9]+$/.test(priceId)) throw new Error("stripe_price_missing");
  return {
    secretKey,
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET?.trim() || null,
    productId,
    priceId,
    appUrl: applicationUrl(mode),
    mode,
    livemode: mode === "live",
  };
}

let client: { key: string; stripe: Stripe } | null = null;

export function stripeClient(): Stripe {
  const config = stripeConfiguration();
  if (!client || client.key !== config.secretKey) {
    client = {
      key: config.secretKey,
      stripe: new Stripe(config.secretKey, {
        apiVersion: STRIPE_API_VERSION,
        maxNetworkRetries: 2,
        timeout: 20_000,
        appInfo: { name: "Novomec", version: "1.0.0" },
      }),
    };
  }
  return client.stripe;
}

export function stripeErrorCategory(error: unknown): {
  category: string;
  code: string | null;
  status: number | null;
  retryable: boolean;
  userMessage: string;
} {
  if (error instanceof Stripe.errors.StripeError) {
    const status = error.statusCode ?? null;
    return {
      category: error.type,
      code: error.code ?? null,
      status,
      retryable:
        error.type === "StripeAPIError" ||
        error.type === "StripeConnectionError" ||
        error.type === "StripeRateLimitError" ||
        Boolean(status && status >= 500),
      userMessage:
        error.type === "StripeCardError"
          ? "O pagamento não foi autorizado. Revise o meio de pagamento na Stripe."
          : "Não foi possível iniciar o pagamento. Tente novamente em alguns instantes.",
    };
  }
  const code = error instanceof Error ? error.message : "unknown";
  return {
    category: "configuration",
    code,
    status: null,
    retryable: false,
    userMessage:
      code.startsWith("stripe_") || code === "app_url_invalid"
        ? "A cobrança ainda não foi configurada para este ambiente."
        : "Não foi possível processar a cobrança agora.",
  };
}
