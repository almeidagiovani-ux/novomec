import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { verifyCredentials } from "@/lib/auth/credentials";
import {
  createSessionToken,
  isAuthSessionConfigured,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
} from "@/lib/auth/session";
import {
  checkLoginLimit,
  clearLoginFailures,
  recordLoginFailure,
} from "@/lib/auth/rate-limit";

const loginSchema = z.object({
  username: z.string().trim().min(2).max(40),
  password: z.string().min(1).max(200),
});

function clientAddress(request: NextRequest): string {
  return (
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "local"
  );
}

function secureRequest(request: NextRequest): boolean {
  return (
    request.nextUrl.protocol === "https:" ||
    request.headers.get("x-forwarded-proto") === "https"
  );
}

export async function POST(request: NextRequest) {
  if (!isAuthSessionConfigured()) {
    return NextResponse.json(
      { erro: "A autenticacao ainda nao foi configurada." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const parsed = loginSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { erro: "Informe usuario e senha." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const username = parsed.data.username.toLowerCase();
  const limitKey = `${clientAddress(request)}:${username}`;
  const limit = checkLoginLimit(limitKey);
  if (!limit.allowed) {
    return NextResponse.json(
      { erro: "Muitas tentativas. Aguarde alguns minutos." },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(limit.retryAfterSeconds),
        },
      },
    );
  }

  const identity = await verifyCredentials(username, parsed.data.password);
  if (!identity) {
    recordLoginFailure(limitKey);
    return NextResponse.json(
      { erro: "Usuario ou senha incorretos." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  clearLoginFailures(limitKey);
  const response = NextResponse.json(
    { usuario: identity.username },
    { headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: createSessionToken(identity.username),
    httpOnly: true,
    sameSite: "lax",
    secure: secureRequest(request),
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
    priority: "high",
  });
  return response;
}
