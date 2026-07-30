import "server-only";

import type Stripe from "stripe";

import { controlDb } from "@/lib/control-db";
import { audit } from "@/features/audit/audit.service";
import { NOVOMEC_PLAN, stripeClient, stripeConfiguration } from "./stripe";
import { stripeResourceMatchesMode } from "./stripe-environment";

function idOf(value: string | { id: string } | null | undefined): string | null {
  return typeof value === "string" ? value : value?.id ?? null;
}

function subscriptionPeriod(subscription: Stripe.Subscription): {
  start: Date | null;
  end: Date | null;
} {
  const items = subscription.items.data;
  if (!items.length) return { start: null, end: null };
  return {
    start: new Date(Math.min(...items.map((item) => item.current_period_start)) * 1000),
    end: new Date(Math.max(...items.map((item) => item.current_period_end)) * 1000),
  };
}

function subscriptionCatalogValid(subscription: Stripe.Subscription): boolean {
  const config = stripeConfiguration();
  return subscription.items.data.some((item) => {
    const product = idOf(item.price.product);
    return (
      item.price.id === config.priceId &&
      product === config.productId &&
      item.price.currency === NOVOMEC_PLAN.currency &&
      item.price.unit_amount === NOVOMEC_PLAN.unitAmount &&
      item.price.recurring?.interval === NOVOMEC_PLAN.interval &&
      stripeResourceMatchesMode(item.price.livemode, config.mode)
    );
  });
}

async function billingForStripeObject(input: {
  tenantId?: string | null;
  customerId?: string | null;
  subscriptionId?: string | null;
}) {
  const billing = await controlDb.billingAccount.findFirst({
    where: {
      OR: [
        ...(input.tenantId ? [{ tenantId: input.tenantId }] : []),
        ...(input.customerId ? [{ stripeCustomerId: input.customerId }] : []),
        ...(input.subscriptionId ? [{ stripeSubscriptionId: input.subscriptionId }] : []),
      ],
    },
    include: { tenant: true },
  });
  if (!billing) throw new Error("billing_account_not_found");
  if (input.tenantId && billing.tenantId !== input.tenantId) throw new Error("tenant_mismatch");
  if (input.customerId && billing.stripeCustomerId && billing.stripeCustomerId !== input.customerId) {
    throw new Error("customer_mismatch");
  }
  return billing;
}

async function handleCheckout(session: Stripe.Checkout.Session, eventAt: Date) {
  if (
    !stripeResourceMatchesMode(
      session.livemode,
      stripeConfiguration().mode,
    )
  ) {
    throw new Error("stripe_environment_mismatch");
  }
  const tenantId = session.metadata?.tenantId ?? session.client_reference_id;
  const customerId = idOf(session.customer);
  const subscriptionId = idOf(session.subscription);
  if (!tenantId || !customerId) throw new Error("checkout_correlation_missing");
  const billing = await billingForStripeObject({ tenantId, customerId });
  const stale =
    billing.lastStripeEventCreatedAt &&
    billing.lastStripeEventCreatedAt > eventAt;
  if (stale) return;
  await controlDb.$transaction([
    controlDb.billingAccount.update({
      where: { id: billing.id },
      data: {
        stripeCustomerId: customerId,
        stripeSubscriptionId: subscriptionId,
        billingStatus: "INCOMPLETE",
        lastWebhookAt: new Date(),
        lastStripeEventCreatedAt: eventAt,
        reconciliationRequired: true,
      },
    }),
    controlDb.checkoutAttempt.updateMany({
      where: { stripeSessionId: session.id },
      data: { status: "COMPLETED" },
    }),
  ]);
}

async function handleSubscription(subscription: Stripe.Subscription, eventAt: Date) {
  if (
    !stripeResourceMatchesMode(
      subscription.livemode,
      stripeConfiguration().mode,
    ) ||
    !subscriptionCatalogValid(subscription)
  ) {
    throw new Error("subscription_catalog_invalid");
  }
  const tenantId = subscription.metadata.tenantId || null;
  const customerId = idOf(subscription.customer);
  const billing = await billingForStripeObject({
    tenantId,
    customerId,
    subscriptionId: subscription.id,
  });
  const period = subscriptionPeriod(subscription);
  const status = subscription.status.toUpperCase();
  const trialAccess =
    subscription.status === "trialing" && subscription.trial_end
      ? new Date(subscription.trial_end * 1000)
      : null;
  const stale =
    billing.lastStripeEventCreatedAt && billing.lastStripeEventCreatedAt > eventAt;
  if (stale) return;
  await controlDb.billingAccount.update({
    where: { id: billing.id },
    data: {
      stripeCustomerId: customerId,
      stripeSubscriptionId: subscription.id,
      stripeProductId: stripeConfiguration().productId,
      stripePriceId: stripeConfiguration().priceId,
      stripeSubscriptionStatus: subscription.status,
      billingStatus:
        status === "ACTIVE"
          ? billing.accessUntil && billing.accessUntil > new Date()
            ? "ACTIVE"
            : "INCOMPLETE"
          : status,
      currentPeriodStart: period.start,
      currentPeriodEnd: period.end,
      accessUntil: trialAccess ?? billing.accessUntil,
      cancelAtPeriodEnd: subscription.cancel_at_period_end,
      canceledAt: subscription.canceled_at ? new Date(subscription.canceled_at * 1000) : null,
      lastWebhookAt: new Date(),
      lastStripeEventCreatedAt: eventAt,
      reconciliationRequired: false,
    },
  });
}

function invoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
  return idOf(invoice.parent?.subscription_details?.subscription);
}

async function handleInvoicePaid(invoice: Stripe.Invoice, eventAt: Date) {
  if (
    !stripeResourceMatchesMode(
      invoice.livemode,
      stripeConfiguration().mode,
    ) ||
    invoice.status !== "paid"
  ) {
    throw new Error("invoice_not_paid");
  }
  const subscriptionId = invoiceSubscriptionId(invoice);
  const customerId = idOf(invoice.customer);
  if (!subscriptionId || !customerId) throw new Error("invoice_subscription_missing");
  const subscription = await stripeClient().subscriptions.retrieve(subscriptionId, {
    expand: ["items.data.price.product"],
  });
  if (!subscriptionCatalogValid(subscription)) throw new Error("invoice_catalog_invalid");
  if (subscription.status !== "active") {
    await audit({
      tenantId: subscription.metadata.tenantId || undefined,
      action: "PAYMENT_EVENT_IGNORED",
      entityType: "Invoice",
      entityId: invoice.id,
      metadata: { subscriptionStatus: subscription.status },
    });
    return;
  }
  const billing = await billingForStripeObject({
    tenantId: subscription.metadata.tenantId || null,
    customerId,
    subscriptionId,
  });
  const period = subscriptionPeriod(subscription);
  if (!period.end) throw new Error("invoice_period_missing");
  const accessUntil =
    billing.accessUntil && billing.accessUntil > period.end ? billing.accessUntil : period.end;
  await controlDb.$transaction([
    controlDb.billingAccount.update({
      where: { id: billing.id },
      data: {
        stripeSubscriptionId: subscription.id,
        stripeSubscriptionStatus: subscription.status,
        billingStatus: "ACTIVE",
        currentPeriodStart: period.start,
        currentPeriodEnd: period.end,
        accessUntil,
        lastInvoiceId: invoice.id,
        lastPaidInvoiceId: invoice.id,
        lastWebhookAt: new Date(),
        lastStripeEventCreatedAt: eventAt,
        reconciliationRequired: false,
      },
    }),
    controlDb.tenant.update({
      where: { id: billing.tenantId },
      data: { status: "ACTIVE" },
    }),
    controlDb.registrationIntent.updateMany({
      where: { tenantId: billing.tenantId },
      data: { status: "COMPLETED" },
    }),
  ]);
  await audit({
    tenantId: billing.tenantId,
    action: "PAYMENT_CONFIRMED",
    entityType: "Invoice",
    entityId: invoice.id,
  });
}

async function handleInvoiceFailed(invoice: Stripe.Invoice, eventAt: Date) {
  if (
    !stripeResourceMatchesMode(
      invoice.livemode,
      stripeConfiguration().mode,
    )
  ) {
    throw new Error("stripe_environment_mismatch");
  }
  const subscriptionId = invoiceSubscriptionId(invoice);
  const customerId = idOf(invoice.customer);
  const billing = await billingForStripeObject({ customerId, subscriptionId });
  const stale =
    billing.lastStripeEventCreatedAt &&
    billing.lastStripeEventCreatedAt > eventAt;
  if (stale) return;
  const operational = Boolean(billing.accessUntil && billing.accessUntil > new Date());
  await controlDb.$transaction([
    controlDb.billingAccount.update({
      where: { id: billing.id },
      data: {
        billingStatus: operational ? "PAST_DUE" : "PAYMENT_REQUIRED",
        stripeSubscriptionStatus: "past_due",
        lastInvoiceId: invoice.id,
        lastPaymentFailedAt: new Date(),
        lastWebhookAt: new Date(),
        lastStripeEventCreatedAt: eventAt,
        reconciliationRequired: true,
      },
    }),
    controlDb.tenant.update({
      where: { id: billing.tenantId },
      data: { status: operational ? "ACTIVE" : "PAYMENT_REQUIRED" },
    }),
  ]);
  await audit({
    tenantId: billing.tenantId,
    action: "PAYMENT_FAILED",
    entityType: "Invoice",
    entityId: invoice.id,
  });
}

export async function processStripeEvent(event: Stripe.Event): Promise<"processed" | "duplicate"> {
  if (
    !stripeResourceMatchesMode(
      event.livemode,
      stripeConfiguration().mode,
    )
  ) {
    throw new Error("stripe_environment_mismatch");
  }
  const existing = await controlDb.stripeWebhookEvent.findUnique({
    where: { stripeEventId: event.id },
  });
  if (existing?.status === "PROCESSED") return "duplicate";
  const object = event.data.object as Stripe.Event.Data.Object;
  const eventAt = new Date(event.created * 1000);
  const inbox = await controlDb.stripeWebhookEvent.upsert({
    where: { stripeEventId: event.id },
    update: {
      attempts: { increment: 1 },
      status: "PROCESSING",
      processingStartedAt: new Date(),
      lastErrorCode: null,
      lastErrorMessage: null,
    },
    create: {
      stripeEventId: event.id,
      eventType: event.type,
      stripeObjectId: "id" in object ? String(object.id) : null,
      stripeCustomerId:
        "customer" in object ? idOf(object.customer as string | { id: string } | null) : null,
      status: "PROCESSING",
      attempts: 1,
      eventCreatedAt: eventAt,
      processingStartedAt: new Date(),
    },
  });
  try {
    switch (event.type) {
      case "checkout.session.completed":
        await handleCheckout(object as Stripe.Checkout.Session, eventAt);
        break;
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
      case "customer.subscription.paused":
      case "customer.subscription.resumed":
        await handleSubscription(object as Stripe.Subscription, eventAt);
        break;
      case "invoice.paid":
        await handleInvoicePaid(object as Stripe.Invoice, eventAt);
        break;
      case "invoice.payment_failed":
      case "invoice.payment_action_required":
        await handleInvoiceFailed(object as Stripe.Invoice, eventAt);
        break;
      default:
        break;
    }
    await controlDb.stripeWebhookEvent.update({
      where: { id: inbox.id },
      data: { status: "PROCESSED", processedAt: new Date() },
    });
    return "processed";
  } catch (error) {
    await controlDb.stripeWebhookEvent.update({
      where: { id: inbox.id },
      data: {
        status: "FAILED",
        lastErrorCode: error instanceof Error ? error.message.slice(0, 100) : "unknown",
        lastErrorMessage: "Processamento não concluído; evento poderá ser reenviado.",
      },
    });
    throw error;
  }
}
