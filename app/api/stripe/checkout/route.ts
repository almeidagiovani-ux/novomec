import { NextRequest, NextResponse } from "next/server";

import { createCheckout } from "@/features/billing/checkout.service";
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
    action: "stripe_checkout",
    key: `${session.userId}:${session.activeTenantId}`,
    limit: 5,
    windowSeconds: 10 * 60,
  });
  if (!limit.allowed) {
    return NextResponse.json({ erro: "Aguarde antes de tentar novamente." }, { status: 429 });
  }
  try {
    return NextResponse.json(await createCheckout(session));
  } catch (error) {
    const detail = stripeErrorCategory(error);
    const status =
      detail.code === "billing_role_required"
        ? 403
        : detail.code === "subscription_already_exists"
          ? 409
          : detail.status && detail.status >= 400 && detail.status < 500
            ? detail.status
            : 503;
    return NextResponse.json(
      {
        erro:
          detail.code === "subscription_already_exists"
            ? "Já existe uma assinatura. Use Gerenciar pagamento."
            : detail.userMessage,
      },
      { status },
    );
  }
}
