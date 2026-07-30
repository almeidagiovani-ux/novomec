import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import Stripe from "stripe";

const API_VERSION = "2026-06-24.dahlia" as const;
const EXPECTED_PRODUCT = "prod_UyXz90PDUdKIkV";
const EXPECTED_PRICE = "price_1Tyb9LJaTgxNlhTp1qXWZCga";
const ENABLED_EVENTS = [
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "invoice.paid",
  "invoice.payment_failed",
  "invoice.payment_action_required",
] as Stripe.WebhookEndpointCreateParams.EnabledEvent[];

async function publicUrl(): Promise<string> {
  const configured = process.env.NOVOMEC_PUBLIC_URL?.trim();
  if (configured && /^https:\/\/[^/]+$/.test(configured)) return configured;
  const runtimeUrl = (
    await readFile(
      resolve(process.cwd(), ".tmp", "novomec-runtime", "public-url.txt"),
      "utf8",
    )
  ).trim();
  if (!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(runtimeUrl)) {
    throw new Error("stripe_public_url_invalid");
  }
  return runtimeUrl;
}

async function validateCatalog(stripe: Stripe) {
  const productId = process.env.STRIPE_PRODUCT_ID?.trim() || EXPECTED_PRODUCT;
  const priceId = process.env.STRIPE_PRICE_ID?.trim() || EXPECTED_PRICE;
  const [product, price] = await Promise.all([
    stripe.products.retrieve(productId),
    stripe.prices.retrieve(priceId, { expand: ["product"] }),
  ]);
  const priceProduct =
    typeof price.product === "string" ? price.product : price.product.id;
  if (
    product.deleted ||
    !product.active ||
    product.name !== "Novomec Essencial" ||
    !product.livemode ||
    !price.active ||
    !price.livemode ||
    priceProduct !== product.id ||
    price.currency !== "brl" ||
    price.unit_amount !== 12_700 ||
    price.recurring?.interval !== "month" ||
    price.type !== "recurring"
  ) {
    throw new Error("stripe_live_catalog_mismatch");
  }
  return { product, price };
}

async function findManagedEndpoint(stripe: Stripe) {
  const configuredId = process.env.STRIPE_WEBHOOK_ENDPOINT_ID?.trim();
  if (configuredId) {
    try {
      return await stripe.webhookEndpoints.retrieve(configuredId);
    } catch (error) {
      if (
        !(error instanceof Stripe.errors.StripeError) ||
        error.statusCode !== 404
      ) {
        throw error;
      }
    }
  }
  const endpoints = await stripe.webhookEndpoints.list({ limit: 100 });
  return (
    endpoints.data.find(
      (endpoint) =>
        endpoint.metadata.app === "novomec" &&
        endpoint.metadata.managed === "local-tunnel" &&
        endpoint.livemode,
    ) ?? null
  );
}

async function main() {
  const key = process.env.STRIPE_SECRET_KEY?.trim() || "";
  if (!/^(sk|rk)_live_/.test(key)) {
    throw new Error("stripe_live_secret_required");
  }
  const stripe = new Stripe(key, {
    apiVersion: API_VERSION,
    maxNetworkRetries: 2,
    timeout: 20_000,
    appInfo: { name: "Novomec Webhook Setup", version: "1.0.0" },
  });
  const [{ product, price }, baseUrl, account] = await Promise.all([
    validateCatalog(stripe),
    publicUrl(),
    stripe.accounts.retrieveCurrent(),
  ]);
  if (!account.charges_enabled || !account.details_submitted) {
    throw new Error("stripe_account_not_ready_for_live_charges");
  }
  const endpointUrl = `${baseUrl}/api/stripe/webhook`;
  let endpoint = await findManagedEndpoint(stripe);
  let secret: string | null = null;

  if (endpoint && !process.env.STRIPE_WEBHOOK_SECRET?.trim()) {
    if (
      endpoint.metadata.app !== "novomec" ||
      endpoint.metadata.managed !== "local-tunnel"
    ) {
      throw new Error("stripe_webhook_secret_missing");
    }
    await stripe.webhookEndpoints.del(endpoint.id);
    endpoint = null;
  }

  if (endpoint) {
    if (!endpoint.livemode) throw new Error("stripe_webhook_mode_mismatch");
    endpoint = await stripe.webhookEndpoints.update(endpoint.id, {
      url: endpointUrl,
      enabled_events: ENABLED_EVENTS,
      disabled: false,
      description: "Novomec - producao local via Cloudflare Tunnel",
      metadata: {
        app: "novomec",
        managed: "local-tunnel",
        environment: "live",
      },
    });
  } else {
    endpoint = await stripe.webhookEndpoints.create({
      url: endpointUrl,
      enabled_events: ENABLED_EVENTS,
      api_version: API_VERSION,
      description: "Novomec - producao local via Cloudflare Tunnel",
      metadata: {
        app: "novomec",
        managed: "local-tunnel",
        environment: "live",
      },
    });
    secret = endpoint.secret ?? null;
    if (!secret) throw new Error("stripe_webhook_secret_missing");
  }

  process.stdout.write(
    JSON.stringify({
      endpointId: endpoint.id,
      endpointUrl,
      webhookSecret: secret,
      productId: product.id,
      priceId: price.id,
      amount: price.unit_amount,
      currency: price.currency,
      interval: price.recurring?.interval,
      chargesEnabled: account.charges_enabled,
      payoutsEnabled: account.payouts_enabled,
    }),
  );
}

main().catch((error) => {
  process.stderr.write(
    error instanceof Error ? error.message : "stripe_webhook_sync_failed",
  );
  process.exitCode = 1;
});
