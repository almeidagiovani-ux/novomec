import { NextRequest, NextResponse } from "next/server";

import { listTenantCustomers } from "@/features/customer/customer.service";
import { sessionFromRequest } from "@/lib/auth/request-auth";
import { withTenantContext } from "@/lib/tenant-db";

export async function GET(request: NextRequest) {
  const session = await sessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ erro: "Autenticacao necessaria." }, { status: 401 });
  }
  if (!session.operationalAccess) {
    return NextResponse.json({ erro: "Pagamento necessario." }, { status: 402 });
  }
  const query = request.nextUrl.searchParams.get("q") ?? "";
  const customers = await withTenantContext(session.activeTenantId, () =>
    listTenantCustomers(query),
  );
  return NextResponse.json(customers, {
    headers: { "Cache-Control": "no-store" },
  });
}
