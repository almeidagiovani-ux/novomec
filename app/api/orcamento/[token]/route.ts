import { NextRequest, NextResponse } from "next/server";

import {
  decidePublicServiceOrder,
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
  const body = (await request.json().catch(() => null)) as {
    decisoes?: Array<{ itemId?: unknown; decisao?: unknown }>;
  } | null;
  const decisions = body?.decisoes?.map((decision) => ({
    itemId: typeof decision.itemId === "string" ? decision.itemId : "",
    decision: decision.decisao,
  }));
  if (
    !TOKEN_PATTERN.test(token) ||
    !decisions?.length ||
    decisions.some(
      (decision) =>
        !decision.itemId ||
        (decision.decision !== "aprovado" && decision.decision !== "recusado"),
    )
  ) {
    return NextResponse.json({ erro: "Confirmacao invalida." }, { status: 400 });
  }
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const order = await decidePublicServiceOrder(
    token,
    decisions as Array<{ itemId: string; decision: "aprovado" | "recusado" }>,
    {
      ip: forwarded,
      userAgent: request.headers.get("user-agent")?.slice(0, 500) ?? null,
    },
  );
  if (!order) return NextResponse.json({ erro: "Orcamento indisponivel." }, { status: 404 });
  return NextResponse.json(order, {
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}
