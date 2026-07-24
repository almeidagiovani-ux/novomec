import { NextRequest, NextResponse } from "next/server";

import {
  connectWhatsApp,
  disconnectWhatsApp,
  getWhatsAppStatus,
} from "@/lib/whatsapp-bridge";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";

function sessionFrom(request: NextRequest) {
  return verifySessionToken(request.cookies.get(SESSION_COOKIE_NAME)?.value);
}

export async function GET(request: NextRequest) {
  if (!sessionFrom(request)) {
    return NextResponse.json({ erro: "Autenticacao necessaria." }, { status: 401 });
  }
  return NextResponse.json(await getWhatsAppStatus(), {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: NextRequest) {
  if (!sessionFrom(request)) {
    return NextResponse.json({ erro: "Autenticacao necessaria." }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as { action?: unknown } | null;
  try {
    const status =
      body?.action === "disconnect"
        ? await disconnectWhatsApp()
        : body?.action === "connect"
          ? await connectWhatsApp()
          : null;
    if (!status) return NextResponse.json({ erro: "Acao invalida." }, { status: 400 });
    return NextResponse.json(status);
  } catch {
    return NextResponse.json({ erro: "Ponte do WhatsApp indisponivel." }, { status: 503 });
  }
}
