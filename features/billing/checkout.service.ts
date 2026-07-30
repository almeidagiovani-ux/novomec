import "server-only";

import { randomUUID } from "node:crypto";

import { controlDb } from "@/lib/control-db";
import type { AuthSession } from "@/lib/auth/session";
import { audit } from "@/features/audit/audit.service";
import { validateStripeCatalog } from "./catalog.service";
import { stripeClient, stripeConfiguration } from "./stripe";
import { stripeResourceMatchesMode } from "./stripe-environment";

export async function createCheckout(
  session: AuthSession,
): Promise<{ url: string; reused: boolean }> {
  if (!["OWNER", "ADMIN"].includes(session.role)) throw new Error("billing_role_required");
  const [tenant, catalog] = await Promise.all([
    controlDb.tenant.findUnique({
      where: { id: session.activeTenantId },
      include: { billing: true },
    }),
    validateStripeCatalog(),
  ]);
  if (!tenant?.billing || tenant.status === "ARCHIVED") throw new Error("tenant_unavailable");
  if (
    tenant.billing.stripeSubscriptionId &&
    ["ACTIVE", "TRIALING", "PAST_DUE"].includes(tenant.billing.billingStatus)
  ) {
    throw new Error("subscription_already_exists");
  }

  const existing = await controlDb.checkoutAttempt.findFirst({
    where: {
      tenantId: tenant.id,
      status: "OPEN",
      expiresAt: { gt: new Date() },
      stripeSessionUrl: { not: null },
    },
    orderBy: { createdAt: "desc" },
  });
  if (existing?.stripeSessionUrl) return { url: existing.stripeSessionUrl, reused: true };

  const stripe = stripeClient();
  const config = stripeConfiguration();
  let customerId = tenant.billing.stripeCustomerId;
  if (!customerId) {
    const customer = await stripe.customers.create(
      {
        name: tenant.name,
        email: session.email.includes("@legacy.novomec.local") ? undefined : session.email,
        metadata: {
          tenantId: tenant.id,
          app: "novomec",
          environment: config.mode,
        },
      },
      { idempotencyKey: `customer:create:${tenant.id}` },
    );
    if (!stripeResourceMatchesMode(customer.livemode, config.mode)) {
      throw new Error("stripe_environment_mismatch");
    }
    customerId = customer.id;
    await controlDb.billingAccount.update({
      where: { tenantId: tenant.id },
      data: { stripeCustomerId: customer.id },
    });
  }

  let attempt = await controlDb.checkoutAttempt.findFirst({
    where: {
      tenantId: tenant.id,
      status: { in: ["CREATING", "UNKNOWN"] },
      createdAt: { gt: new Date(Date.now() - 30 * 60 * 1000) },
    },
    orderBy: { createdAt: "desc" },
  });
  attempt ??= await controlDb.checkoutAttempt.create({
    data: {
      tenantId: tenant.id,
      idempotencyKey: `checkout:create:${tenant.id}:${randomUUID()}`,
      status: "CREATING",
    },
  });
  let checkout;
  try {
    checkout = await stripe.checkout.sessions.create(
      {
        mode: "subscription",
        customer: customerId,
        line_items: [{ price: catalog.price.id, quantity: 1 }],
        client_reference_id: tenant.id,
        success_url: `${config.appUrl}/cobranca/sucesso?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${config.appUrl}/cobranca`,
        metadata: { tenantId: tenant.id, app: "novomec" },
        subscription_data: { metadata: { tenantId: tenant.id, app: "novomec" } },
        locale: "pt-BR",
        allow_promotion_codes: false,
      },
      { idempotencyKey: attempt.idempotencyKey },
    );
  } catch (error) {
    await controlDb.$transaction([
      controlDb.checkoutAttempt.update({
        where: { id: attempt.id },
        data: {
          status: "UNKNOWN",
          lastErrorCode:
            error instanceof Error ? error.message.slice(0, 100) : "unknown",
        },
      }),
      controlDb.billingAccount.update({
        where: { tenantId: tenant.id },
        data: { reconciliationRequired: true },
      }),
    ]);
    throw error;
  }
  if (
    !checkout.url ||
    !stripeResourceMatchesMode(checkout.livemode, config.mode)
  ) {
    throw new Error("stripe_checkout_invalid");
  }
  await controlDb.$transaction([
    controlDb.checkoutAttempt.update({
      where: { id: attempt.id },
      data: {
        stripeSessionId: checkout.id,
        stripeSessionUrl: checkout.url,
        status: "OPEN",
        expiresAt: checkout.expires_at ? new Date(checkout.expires_at * 1000) : null,
      },
    }),
    controlDb.billingAccount.update({
      where: { tenantId: tenant.id },
      data: {
        billingStatus: "CHECKOUT_PENDING",
        stripeProductId: catalog.product.id,
        stripePriceId: catalog.price.id,
      },
    }),
  ]);
  await audit({
    tenantId: tenant.id,
    actorUserId: session.userId,
    action: "CHECKOUT_CREATED",
    entityType: "CheckoutAttempt",
    entityId: attempt.id,
  });
  return { url: checkout.url, reused: false };
}

export async function createPortal(session: AuthSession): Promise<string> {
  if (!["OWNER", "ADMIN"].includes(session.role)) throw new Error("billing_role_required");
  const billing = await controlDb.billingAccount.findUnique({
    where: { tenantId: session.activeTenantId },
  });
  if (!billing?.stripeCustomerId) throw new Error("stripe_customer_missing");
  let attempt = await controlDb.portalAttempt.findFirst({
    where: {
      tenantId: session.activeTenantId,
      status: { in: ["CREATING", "UNKNOWN"] },
      createdAt: { gt: new Date(Date.now() - 30 * 60 * 1000) },
    },
    orderBy: { createdAt: "desc" },
  });
  attempt ??= await controlDb.portalAttempt.create({
    data: {
      tenantId: session.activeTenantId,
      idempotencyKey: `portal:create:${session.activeTenantId}:${randomUUID()}`,
      status: "CREATING",
    },
  });
  let portal;
  try {
    portal = await stripeClient().billingPortal.sessions.create(
      {
        customer: billing.stripeCustomerId,
        return_url: `${stripeConfiguration().appUrl}/cobranca`,
        locale: "pt-BR",
      },
      { idempotencyKey: attempt.idempotencyKey },
    );
  } catch (error) {
    await controlDb.portalAttempt.update({
      where: { id: attempt.id },
      data: { status: "UNKNOWN" },
    });
    throw error;
  }
  if (
    !stripeResourceMatchesMode(
      portal.livemode,
      stripeConfiguration().mode,
    ) ||
    !portal.url
  ) {
    throw new Error("stripe_portal_invalid");
  }
  await controlDb.portalAttempt.update({
    where: { id: attempt.id },
    data: { status: "CREATED" },
  });
  await audit({
    tenantId: session.activeTenantId,
    actorUserId: session.userId,
    action: "PORTAL_CREATED",
    entityType: "PortalAttempt",
    entityId: attempt.id,
  });
  return portal.url;
}
