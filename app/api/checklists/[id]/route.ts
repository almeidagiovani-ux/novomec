import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import {
  getVehicleChecklist,
  updateVehicleChecklist,
} from "@/features/checklist/checklist.service";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";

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

function sessionFrom(request: NextRequest) {
  return verifySessionToken(request.cookies.get(SESSION_COOKIE_NAME)?.value);
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = sessionFrom(request);
  if (!session) return NextResponse.json({ erro: "Autenticacao necessaria." }, { status: 401 });
  const checklist = await getVehicleChecklist((await params).id, session.username);
  if (!checklist) return NextResponse.json({ erro: "Checklist nao encontrado." }, { status: 404 });
  return NextResponse.json(checklist, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = sessionFrom(request);
  if (!session) return NextResponse.json({ erro: "Autenticacao necessaria." }, { status: 401 });
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ erro: "Atualizacao invalida." }, { status: 400 });

  const result = await updateVehicleChecklist((await params).id, session.username, parsed.data);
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
