import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { confirmCheckoutSession } from "@/features/billing/reconciliation.service";
import { stripeErrorCategory } from "@/features/billing/stripe";
import { consumeRateLimit } from "@/features/security/rate-limit.service";
import {
  sessionFromRequest,
  validMutationOrigin,
} from "@/lib/auth/request-auth";

const schema = z.object({
  sessionId: z.string().regex(/^cs_(test_|live_)?[A-Za-z0-9]+$/),
});

export async function POST(request: NextRequest) {
  if (!validMutationOrigin(request)) {
    return NextResponse.json({ erro: "Origem inválida." }, { status: 403 });
  }
  const session = await sessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { erro: "Autenticação necessária." },
      { status: 401 },
    );
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { erro: "Sessão de pagamento inválida." },
      { status: 400 },
    );
  }
  const limit = await consumeRateLimit({
    action: "stripe_checkout_confirmation",
    key: `${session.userId}:${session.activeTenantId}`,
    limit: 10,
    windowSeconds: 10 * 60,
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { erro: "Aguarde antes de tentar novamente." },
      { status: 429 },
    );
  }
  try {
    return NextResponse.json(
      await confirmCheckoutSession(session, parsed.data.sessionId),
    );
  } catch (error) {
    const detail = stripeErrorCategory(error);
    return NextResponse.json(
      { erro: detail.userMessage },
      { status: detail.status && detail.status < 500 ? detail.status : 503 },
    );
  }
}
