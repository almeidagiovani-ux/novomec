import "server-only";

import type Stripe from "stripe";

import { NOVOMEC_PLAN, stripeClient, stripeConfiguration } from "./stripe";

export type ValidatedCatalog = {
  product: Stripe.Product;
  price: Stripe.Price;
};

export async function validateStripeCatalog(): Promise<ValidatedCatalog> {
  const config = stripeConfiguration();
  const stripe = stripeClient();
  const [product, price] = await Promise.all([
    stripe.products.retrieve(config.productId),
    stripe.prices.retrieve(config.priceId, { expand: ["product"] }),
  ]);
  const priceProduct = typeof price.product === "string" ? price.product : price.product.id;
  if (
    product.deleted ||
    !product.active ||
    product.livemode ||
    !price.active ||
    price.livemode ||
    priceProduct !== product.id ||
    price.currency !== NOVOMEC_PLAN.currency ||
    price.unit_amount !== NOVOMEC_PLAN.unitAmount ||
    price.recurring?.interval !== NOVOMEC_PLAN.interval ||
    price.type !== "recurring"
  ) {
    throw new Error("stripe_catalog_mismatch");
  }
  return { product, price };
}
