import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import {
  getVehicleChecklist,
  updateVehicleChecklist,
} from "@/features/checklist/checklist.service";
import { hasTenantRole, sessionFromRequest } from "@/lib/auth/request-auth";
import { withTenantContext } from "@/lib/tenant-db";

const updateSchema = z.object({
  item: z.object({
    id: z.string().uuid(),
    status: z.enum(["pendente", "ok", "atencao", "nao_aplicavel"]).optional(),
    observacao: z.string().trim().max(500).nullable().optional(),
  }).optional(),
  odometro: z.number().int().min(0).max(9_999_999).nullable().optional(),
  observacoes: z.string().trim().max(2000).nullable().optional(),
  action: z.enum(["concluir", "reabrir"]).optional(),
});

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await sessionFromRequest(request);
  if (!session) return NextResponse.json({ erro: "Autenticacao necessaria." }, { status: 401 });
  if (!session.operationalAccess) return NextResponse.json({ erro: "Pagamento necessário." }, { status: 402 });
  const checklistId = (await params).id;
  const checklist = await withTenantContext(session.activeTenantId, () =>
    getVehicleChecklist(checklistId, session.userId),
  );
  if (!checklist) return NextResponse.json({ erro: "Checklist nao encontrado." }, { status: 404 });
  return NextResponse.json(checklist, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await sessionFromRequest(request);
  if (!session) return NextResponse.json({ erro: "Autenticacao necessaria." }, { status: 401 });
  if (!session.operationalAccess) return NextResponse.json({ erro: "Pagamento necessário." }, { status: 402 });
  if (!hasTenantRole(session, ["OWNER", "ADMIN", "TECHNICIAN"])) {
    return NextResponse.json({ erro: "Permissão insuficiente." }, { status: 403 });
  }
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ erro: "Atualizacao invalida." }, { status: 400 });

  const checklistId = (await params).id;
  const result = await withTenantContext(session.activeTenantId, () =>
    updateVehicleChecklist(checklistId, session.userId, parsed.data),
  );
  if (!result.checklist) {
    return NextResponse.json({ erro: "Checklist nao encontrado." }, { status: 404 });
  }
  if (result.pending) {
    return NextResponse.json(
      { erro: `Ainda existem ${result.pending} itens pendentes.`, checklist: result.checklist },
      { status: 409 },
    );
  }
  return NextResponse.json(result.checklist);
}
