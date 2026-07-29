import { NextRequest, NextResponse } from "next/server";
import {
  createVehicleChecklist,
  listVehicleChecklists,
} from "@/features/checklist/checklist.service";
import { placaSchema } from "@/features/vehicle-search/schemas/search-vehicle.schema";
import { hasTenantRole, sessionFromRequest } from "@/lib/auth/request-auth";
import { withTenantContext } from "@/lib/tenant-db";

export async function GET(request: NextRequest) {
  const session = await sessionFromRequest(request);
  if (!session) return NextResponse.json({ erro: "Autenticacao necessaria." }, { status: 401 });
  if (!session.operationalAccess) return NextResponse.json({ erro: "Pagamento necessário." }, { status: 402 });
  return NextResponse.json(await withTenantContext(session.activeTenantId, () => listVehicleChecklists(session.userId)), {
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
  const body = (await request.json().catch(() => null)) as { placa?: unknown } | null;
  const parsed = placaSchema.safeParse(body?.placa);
  if (!parsed.success) return NextResponse.json({ erro: "Placa invalida." }, { status: 400 });

  const checklist = await withTenantContext(session.activeTenantId, () =>
    createVehicleChecklist(parsed.data, session.userId),
  );
  if (!checklist) {
    return NextResponse.json(
      { erro: "Consulte a placa antes de iniciar o checklist." },
      { status: 409 },
    );
  }
  return NextResponse.json(checklist, { status: 201 });
}
