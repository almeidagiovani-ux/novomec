import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import {
  customerDocumentSchema,
  customerEmailSchema,
  customerNameSchema,
  customerPhoneSchema,
} from "@/features/customer/validation";
import {
  getServiceOrder,
  updateServiceOrder,
} from "@/features/service-order/service-order.service";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";

const cents = z.number().int().min(0).max(100_000_000);
const itemFields = z.object({
  tipo: z.enum(["servico", "peca"]),
  descricao: z.string().trim().min(2).max(300),
  quantidade: z.number().positive().max(999),
  valor_centavos: cents,
});
const updateSchema = z.object({
  fields: z.object({
    cliente_nome: customerNameSchema.nullable().optional(),
    cliente_email: customerEmailSchema.nullable().optional(),
    cliente_telefone: customerPhoneSchema.nullable().optional(),
    cliente_documento: customerDocumentSchema.nullable().optional(),
    odometro: z.number().int().min(0).max(9_999_999).nullable().optional(),
    relato_cliente: z.string().trim().max(2000).nullable().optional(),
    observacoes_internas: z.string().trim().max(2000).nullable().optional(),
    desconto_centavos: cents.optional(),
  }).optional(),
  add_item: itemFields.optional(),
  item: itemFields.partial().extend({ id: z.string().uuid() }).optional(),
  remove_item: z.string().uuid().optional(),
  action: z.enum(["solicitar_aprovacao", "aprovar", "iniciar", "concluir", "reabrir"]).optional(),
});

function sessionFrom(request: NextRequest) {
  return verifySessionToken(request.cookies.get(SESSION_COOKIE_NAME)?.value);
}

function orderId(value: string): number | null {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = sessionFrom(request);
  const id = orderId((await params).id);
  if (!session) return NextResponse.json({ erro: "Autenticacao necessaria." }, { status: 401 });
  if (!id) return NextResponse.json({ erro: "OS invalida." }, { status: 400 });
  const order = await getServiceOrder(id, session.username);
  if (!order) return NextResponse.json({ erro: "OS nao encontrada." }, { status: 404 });
  return NextResponse.json(order, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = sessionFrom(request);
  const id = orderId((await params).id);
  if (!session) return NextResponse.json({ erro: "Autenticacao necessaria." }, { status: 401 });
  if (!id) return NextResponse.json({ erro: "OS invalida." }, { status: 400 });
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ erro: "Atualizacao invalida." }, { status: 400 });
  const result = await updateServiceOrder(id, session.username, parsed.data);
  if (!result.order) return NextResponse.json({ erro: "OS nao encontrada." }, { status: 404 });
  if (result.reason) return NextResponse.json({ erro: result.reason, ordem: result.order }, { status: 409 });
  return NextResponse.json(result.order);
}
