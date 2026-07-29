import { NextRequest, NextResponse } from "next/server";

import { controlDb } from "@/lib/control-db";
import { sessionFromRequest } from "@/lib/auth/request-auth";

export async function GET(request: NextRequest) {
  const session = await sessionFromRequest(request);
  if (!session) return NextResponse.json({ erro: "Autenticação necessária." }, { status: 401 });
  const billing = await controlDb.billingAccount.findUnique({
    where: { tenantId: session.activeTenantId },
  });
  return NextResponse.json(
    {
      tenantName: session.tenantName,
      tenantStatus: session.tenantStatus,
      operationalAccess: session.operationalAccess,
      billingOnly: session.billingOnly,
      warning: session.billingWarning,
      status: billing?.billingStatus ?? "NOT_STARTED",
      accessUntil: billing?.accessUntil,
      currentPeriodEnd: billing?.currentPeriodEnd,
      cancelAtPeriodEnd: billing?.cancelAtPeriodEnd ?? false,
      hasCustomer: Boolean(billing?.stripeCustomerId),
      plan: {
        name: "Novomec Essencial",
        amount: 12_700,
        currency: "BRL",
        interval: "month",
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
