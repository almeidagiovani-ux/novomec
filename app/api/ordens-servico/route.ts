import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import {
  createServiceOrder,
  listServiceOrders,
} from "@/features/service-order/service-order.service";
import { hasTenantRole, sessionFromRequest } from "@/lib/auth/request-auth";
import { withTenantContext } from "@/lib/tenant-db";

const createSchema = z.object({ checklist_id: z.string().uuid() });

export async function GET(request: NextRequest) {
  const session = await sessionFromRequest(request);
  if (!session) return NextResponse.json({ erro: "Autenticacao necessaria." }, { status: 401 });
  if (!session.operationalAccess) return NextResponse.json({ erro: "Pagamento necessário." }, { status: 402 });
  return NextResponse.json(await withTenantContext(session.activeTenantId, () => listServiceOrders(session.userId)), {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: NextRequest) {
  const session = await sessionFromRequest(request);
  if (!session) return NextResponse.json({ erro: "Autenticacao necessaria." }, { status: 401 });
  if (!session.operationalAccess) return NextResponse.json({ erro: "Pagamento necessário." }, { status: 402 });
  if (!hasTenantRole(session, ["OWNER", "ADMIN", "TECHNICIAN"])) {
    return NextResponse.json({ erro: "Permissão insuficiente." }, { status: 403 });
  }
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ erro: "Checklist invalido." }, { status: 400 });
  const result = await withTenantContext(session.activeTenantId, () =>
    createServiceOrder(parsed.data.checklist_id, session.userId),
  );
  if (!result.order) {
    return NextResponse.json(
      { erro: result.reason === "checklist_incompleto" ? "Conclua o checklist antes de gerar a OS." : "Checklist nao encontrado." },
      { status: result.reason ? 409 : 404 },
    );
  }
  return NextResponse.json(result.order, { status: 201 });
}
