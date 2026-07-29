import { NextRequest, NextResponse } from "next/server";

import { createPortal } from "@/features/billing/checkout.service";
import { stripeErrorCategory } from "@/features/billing/stripe";
import { consumeRateLimit } from "@/features/security/rate-limit.service";
import { sessionFromRequest, validMutationOrigin } from "@/lib/auth/request-auth";

export async function POST(request: NextRequest) {
  if (!validMutationOrigin(request)) {
    return NextResponse.json({ erro: "Origem inválida." }, { status: 403 });
  }
  const session = await sessionFromRequest(request);
  if (!session) return NextResponse.json({ erro: "Autenticação necessária." }, { status: 401 });
  const limit = await consumeRateLimit({
    action: "stripe_portal",
    key: `${session.userId}:${session.activeTenantId}`,
    limit: 10,
    windowSeconds: 10 * 60,
  });
  if (!limit.allowed) return NextResponse.json({ erro: "Aguarde e tente novamente." }, { status: 429 });
  try {
    return NextResponse.json({ url: await createPortal(session) });
  } catch (error) {
    const detail = stripeErrorCategory(error);
    return NextResponse.json({ erro: detail.userMessage }, { status: 503 });
  }
}
