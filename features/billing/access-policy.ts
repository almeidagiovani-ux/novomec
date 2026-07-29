export type BillingSnapshot = {
  tenantStatus: string;
  billingExempt: boolean;
  billingStatus: string | null;
  accessUntil: Date | null;
};

export type AccessDecision = {
  operational: boolean;
  billingOnly: boolean;
  warning: "PAST_DUE" | "CANCELING" | null;
  reason: string | null;
};

export function decideTenantAccess(
  snapshot: BillingSnapshot,
  now = new Date(),
): AccessDecision {
  if (snapshot.tenantStatus === "SUSPENDED_MANUAL" || snapshot.tenantStatus === "ARCHIVED") {
    return { operational: false, billingOnly: false, warning: null, reason: "TENANT_SUSPENDED" };
  }
  if (snapshot.billingExempt) {
    return { operational: true, billingOnly: false, warning: null, reason: null };
  }

  const paidPeriodActive = Boolean(snapshot.accessUntil && snapshot.accessUntil > now);
  const status = snapshot.billingStatus ?? "NOT_STARTED";
  if (status === "TRIALING" && paidPeriodActive) {
    return { operational: true, billingOnly: false, warning: null, reason: null };
  }
  if (status === "ACTIVE" && paidPeriodActive) {
    return { operational: true, billingOnly: false, warning: null, reason: null };
  }
  if (status === "PAST_DUE" && paidPeriodActive) {
    return { operational: true, billingOnly: false, warning: "PAST_DUE", reason: null };
  }
  if (status === "CANCELED" && paidPeriodActive) {
    return { operational: true, billingOnly: false, warning: "CANCELING", reason: null };
  }
  return { operational: false, billingOnly: true, warning: null, reason: "PAYMENT_REQUIRED" };
}
