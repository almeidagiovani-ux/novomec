import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import {
  createServiceOrder,
  listServiceOrders,
} from "@/features/service-order/service-order.service";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";

const createSchema = z.object({ checklist_id: z.string().uuid() });

function sessionFrom(request: NextRequest) {
  return verifySessionToken(request.cookies.get(SESSION_COOKIE_NAME)?.value);
}

export async function GET(request: NextRequest) {
  const session = sessionFrom(request);
  if (!session) return NextResponse.json({ erro: "Autenticacao necessaria." }, { status: 401 });
  return NextResponse.json(await listServiceOrders(session.username), {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: NextRequest) {
  const session = sessionFrom(request);
  if (!session) return NextResponse.json({ erro: "Autenticacao necessaria." }, { status: 401 });
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ erro: "Checklist invalido." }, { status: 400 });
  const result = await createServiceOrder(parsed.data.checklist_id, session.username);
  if (!result.order) {
    return NextResponse.json(
      { erro: result.reason === "checklist_incompleto" ? "Conclua o checklist antes de gerar a OS." : "Checklist nao encontrado." },
      { status: result.reason ? 409 : 404 },
    );
  }
  return NextResponse.json(result.order, { status: 201 });
}
