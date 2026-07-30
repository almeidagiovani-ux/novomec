import "server-only";

import type Stripe from "stripe";

import { audit } from "@/features/audit/audit.service";
import { controlDb } from "@/lib/control-db";
import type { AuthSession } from "@/lib/auth/session";
import { NOVOMEC_PLAN, stripeClient, stripeConfiguration } from "./stripe";
import { stripeResourceMatchesMode } from "./stripe-environment";

function idOf(value: string | { id: string } | null | undefined): string | null {
  return typeof value === "string" ? value : value?.id ?? null;
}

function subscriptionPeriod(subscription: Stripe.Subscription) {
  if (!subscription.items.data.length) return { start: null, end: null };
  return {
    start: new Date(
      Math.min(...subscription.items.data.map((item) => item.current_period_start)) * 1000,
    ),
    end: new Date(
      Math.max(...subscription.items.data.map((item) => item.current_period_end)) * 1000,
    ),
  };
}

function hasExpectedPlan(subscription: Stripe.Subscription): boolean {
  const config = stripeConfiguration();
  return subscription.items.data.some((item) => {
    const productId = idOf(item.price.product);
    return (
      item.price.id === config.priceId &&
      productId === config.productId &&
      item.price.currency === NOVOMEC_PLAN.currency &&
      item.price.unit_amount === NOVOMEC_PLAN.unitAmount &&
      item.price.recurring?.interval === NOVOMEC_PLAN.interval &&
      stripeResourceMatchesMode(item.price.livemode, config.mode)
    );
  });
}

function latestInvoice(subscription: Stripe.Subscription): Stripe.Invoice | null {
  const invoice = subscription.latest_invoice;
  return invoice && typeof invoice !== "string" && !("deleted" in invoice) ? invoice : null;
}

export type ReconciliationResult = {
  tenantId: string;
  status: string;
  operational: boolean;
};

export async function confirmCheckoutSession(
  auth: AuthSession,
  checkoutSessionId: string,
): Promise<ReconciliationResult | { tenantId: string; status: "PENDING"; operational: false }> {
  if (!["OWNER", "ADMIN"].includes(auth.role)) {
    throw new Error("billing_role_required");
  }
  const attempt = await controlDb.checkoutAttempt.findFirst({
    where: {
      tenantId: auth.activeTenantId,
      stripeSessionId: checkoutSessionId,
    },
  });
  if (!attempt) throw new Error("checkout_attempt_not_found");

  const checkout = await stripeClient().checkout.sessions.retrieve(
    checkoutSessionId,
  );
  const config = stripeConfiguration();
  const tenantId = checkout.metadata?.tenantId ?? checkout.client_reference_id;
  if (
    !stripeResourceMatchesMode(checkout.livemode, config.mode) ||
    tenantId !== auth.activeTenantId
  ) {
    throw new Error("stripe_tenant_mismatch");
  }
  if (checkout.status !== "complete" || checkout.payment_status !== "paid") {
    return {
      tenantId: auth.activeTenantId,
      status: "PENDING",
      operational: false,
    };
  }

  const customerId = idOf(checkout.customer);
  const subscriptionId = idOf(checkout.subscription);
  if (!customerId || !subscriptionId) {
    throw new Error("checkout_correlation_missing");
  }
  const billing = await controlDb.billingAccount.findUnique({
    where: { tenantId: auth.activeTenantId },
  });
  if (
    !billing ||
    (billing.stripeCustomerId && billing.stripeCustomerId !== customerId)
  ) {
    throw new Error("stripe_customer_mismatch");
  }

  await controlDb.$transaction([
    controlDb.billingAccount.update({
      where: { id: billing.id },
      data: {
        stripeCustomerId: customerId,
        stripeSubscriptionId: subscriptionId,
        billingStatus: "INCOMPLETE",
        reconciliationRequired: true,
      },
    }),
    controlDb.checkoutAttempt.update({
      where: { id: attempt.id },
      data: { status: "COMPLETED" },
    }),
  ]);
  return reconcileBillingAccount(auth.activeTenantId);
}

export async function reconcileBillingAccount(tenantId: string): Promise<ReconciliationResult> {
  const billing = await controlDb.billingAccount.findUnique({
    where: { tenantId },
    include: { tenant: true },
  });
  if (!billing) throw new Error("billing_account_not_found");
  if (billing.tenant.billingExempt) {
    return { tenantId, status: "EXEMPT", operational: true };
  }
  if (!billing.stripeSubscriptionId) {
    await controlDb.billingAccount.update({
      where: { id: billing.id },
      data: { reconciliationRequired: false },
    });
    return { tenantId, status: billing.billingStatus, operational: false };
  }

  const subscription = await stripeClient().subscriptions.retrieve(
    billing.stripeSubscriptionId,
    { expand: ["items.data.price.product", "latest_invoice"] },
  );
  if (
    !stripeResourceMatchesMode(
      subscription.livemode,
      stripeConfiguration().mode,
    ) ||
    !hasExpectedPlan(subscription)
  ) {
    await controlDb.billingAccount.update({
      where: { id: billing.id },
      data: { billingStatus: "ERROR", reconciliationRequired: true },
    });
    throw new Error("stripe_catalog_mismatch");
  }
  const customerId = idOf(subscription.customer);
  if (
    !customerId ||
    (billing.stripeCustomerId && billing.stripeCustomerId !== customerId) ||
    (subscription.metadata.tenantId && subscription.metadata.tenantId !== tenantId)
  ) {
    throw new Error("stripe_tenant_mismatch");
  }

  const now = new Date();
  const period = subscriptionPeriod(subscription);
  const invoice = latestInvoice(subscription);
  const trialUntil =
    subscription.status === "trialing" && subscription.trial_end
      ? new Date(subscription.trial_end * 1000)
      : null;
  const paidPeriod =
    invoice?.status === "paid" && period.end
      ? billing.accessUntil && billing.accessUntil > period.end
        ? billing.accessUntil
        : period.end
      : null;
  const accessUntil = trialUntil ?? paidPeriod ?? billing.accessUntil;
  const operational = Boolean(accessUntil && accessUntil > now);
  const remoteStatus = subscription.status.toUpperCase();
  const billingStatus =
    subscription.status === "active"
      ? operational
        ? "ACTIVE"
        : "INCOMPLETE"
      : subscription.status === "past_due"
        ? operational
          ? "PAST_DUE"
          : "PAYMENT_REQUIRED"
        : remoteStatus;

  await controlDb.$transaction([
    controlDb.billingAccount.update({
      where: { id: billing.id },
      data: {
        stripeCustomerId: customerId,
        stripeProductId: stripeConfiguration().productId,
        stripePriceId: stripeConfiguration().priceId,
        stripeSubscriptionStatus: subscription.status,
        billingStatus,
        currentPeriodStart: period.start,
        currentPeriodEnd: period.end,
        accessUntil,
        cancelAtPeriodEnd: subscription.cancel_at_period_end,
        canceledAt: subscription.canceled_at
          ? new Date(subscription.canceled_at * 1000)
          : null,
        lastInvoiceId: invoice?.id ?? billing.lastInvoiceId,
        lastPaidInvoiceId:
          invoice?.status === "paid" ? invoice.id : billing.lastPaidInvoiceId,
        reconciliationRequired: false,
      },
    }),
    controlDb.tenant.update({
      where: { id: tenantId },
      data: {
        status: operational
          ? "ACTIVE"
          : ["canceled", "unpaid", "paused"].includes(subscription.status)
            ? remoteStatus
            : "PAYMENT_REQUIRED",
      },
    }),
  ]);
  await audit({
    tenantId,
    action: "BILLING_RECONCILED",
    entityType: "BillingAccount",
    entityId: billing.id,
    metadata: { status: billingStatus, operational },
  });
  return { tenantId, status: billingStatus, operational };
}

export async function reconcilePendingBilling(): Promise<ReconciliationResult[]> {
  const accounts = await controlDb.billingAccount.findMany({
    where: {
      tenant: { billingExempt: false },
      stripeSubscriptionId: { not: null },
      OR: [
        { reconciliationRequired: true },
        { lastWebhookAt: null },
        { lastWebhookAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
      ],
    },
    select: { tenantId: true },
  });
  const results: ReconciliationResult[] = [];
  for (const account of accounts) {
    results.push(await reconcileBillingAccount(account.tenantId));
  }
  return results;
}
