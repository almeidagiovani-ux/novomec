import { NextRequest, NextResponse } from "next/server";

import {
  revokeSessionToken,
  SESSION_COOKIE_NAME,
} from "@/lib/auth/session";
import { secureRequest, validMutationOrigin } from "@/lib/auth/request-auth";

export async function POST(request: NextRequest) {
  if (!validMutationOrigin(request)) {
    return NextResponse.json({ erro: "Origem da solicitação inválida." }, { status: 403 });
  }
  await revokeSessionToken(request.cookies.get(SESSION_COOKIE_NAME)?.value);
  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: secureRequest(request),
    path: "/",
    maxAge: 0,
  });
  return response;
}
