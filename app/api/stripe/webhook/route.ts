import { NextRequest, NextResponse } from "next/server";

import { processStripeEvent } from "@/features/billing/webhook.service";
import { stripeClient, stripeConfiguration } from "@/features/billing/stripe";

export async function POST(request: NextRequest) {
  const signature = request.headers.get("stripe-signature");
  let secret: string | null;
  try {
    secret = stripeConfiguration().webhookSecret;
  } catch {
    return NextResponse.json({ erro: "Webhook não configurado." }, { status: 503 });
  }
  if (!signature || !secret) {
    return NextResponse.json({ erro: "Assinatura ausente." }, { status: 400 });
  }
  const rawBody = await request.text();
  let event;
  try {
    event = stripeClient().webhooks.constructEvent(rawBody, signature, secret);
  } catch {
    return NextResponse.json({ erro: "Assinatura inválida." }, { status: 400 });
  }
  try {
    const status = await processStripeEvent(event);
    return NextResponse.json({ received: true, status });
  } catch {
    return NextResponse.json({ erro: "Evento não processado." }, { status: 500 });
  }
}
