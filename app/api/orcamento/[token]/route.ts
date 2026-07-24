import { NextRequest, NextResponse } from "next/server";

import {
  approvePublicServiceOrder,
  getPublicServiceOrder,
} from "@/features/service-order/service-order.service";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{40,60}$/;

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const token = (await params).token;
  if (!TOKEN_PATTERN.test(token)) {
    return NextResponse.json({ erro: "Orcamento invalido." }, { status: 404 });
  }
  const order = await getPublicServiceOrder(token);
  if (!order) return NextResponse.json({ erro: "Orcamento indisponivel." }, { status: 404 });
  return NextResponse.json(order, {
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const token = (await params).token;
  const body = (await request.json().catch(() => null)) as { aceite?: unknown } | null;
  if (!TOKEN_PATTERN.test(token) || body?.aceite !== true) {
    return NextResponse.json({ erro: "Confirmacao invalida." }, { status: 400 });
  }
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const order = await approvePublicServiceOrder(token, {
    ip: forwarded,
    userAgent: request.headers.get("user-agent")?.slice(0, 500) ?? null,
  });
  if (!order) return NextResponse.json({ erro: "Orcamento indisponivel." }, { status: 404 });
  return NextResponse.json(order, {
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}
