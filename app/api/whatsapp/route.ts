import { NextRequest, NextResponse } from "next/server";

import {
  connectWhatsApp,
  disconnectWhatsApp,
  getWhatsAppStatus,
  resetWhatsApp,
} from "@/lib/whatsapp-bridge";
import { hasTenantRole, sessionFromRequest } from "@/lib/auth/request-auth";

export async function GET(request: NextRequest) {
  const session = await sessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ erro: "Autenticacao necessaria." }, { status: 401 });
  }
  if (!session.operationalAccess) return NextResponse.json({ erro: "Pagamento necessário." }, { status: 402 });
  return NextResponse.json(await getWhatsAppStatus(session.activeTenantId), {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: NextRequest) {
  const session = await sessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ erro: "Autenticacao necessaria." }, { status: 401 });
  }
  if (!session.operationalAccess) return NextResponse.json({ erro: "Pagamento necessário." }, { status: 402 });
  const body = (await request.json().catch(() => null)) as { action?: unknown } | null;
  if (
    body?.action === "disconnect" &&
    !hasTenantRole(session, ["OWNER", "ADMIN"])
  ) {
    return NextResponse.json({ erro: "Permissão insuficiente." }, { status: 403 });
  }
  if (
    body?.action !== "connect" &&
    body?.action !== "reset" &&
    body?.action !== "disconnect"
  ) {
    return NextResponse.json({ erro: "Acao invalida." }, { status: 400 });
  }
  try {
    const status =
      body?.action === "disconnect"
        ? await disconnectWhatsApp(session.activeTenantId)
        : body?.action === "connect"
          ? await connectWhatsApp(session.activeTenantId)
          : body?.action === "reset"
            ? await resetWhatsApp(session.activeTenantId)
          : null;
    if (!status) return NextResponse.json({ erro: "Acao invalida." }, { status: 400 });
    return NextResponse.json(status);
  } catch {
    return NextResponse.json({ erro: "Ponte do WhatsApp indisponivel." }, { status: 503 });
  }
}
