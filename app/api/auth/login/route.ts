import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { authenticateUser, recordLogin } from "@/features/auth/auth.service";
import {
  createDatabaseSession,
  SESSION_ABSOLUTE_TTL_SECONDS,
  SESSION_COOKIE_NAME,
} from "@/lib/auth/session";
import {
  clientAddress,
  requestFingerprint,
  secureRequest,
  validMutationOrigin,
} from "@/lib/auth/request-auth";
import {
  checkLoginLimit,
  clearLoginFailures,
  recordLoginFailure,
} from "@/lib/auth/rate-limit";

const loginSchema = z.object({
  username: z.string().trim().min(2).max(254),
  password: z.string().min(1).max(200),
});

export async function POST(request: NextRequest) {
  if (!validMutationOrigin(request)) {
    return NextResponse.json({ erro: "Origem da solicitação inválida." }, { status: 403 });
  }
  const parsed = loginSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { erro: "Informe e-mail ou usuário e senha." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const identity = parsed.data.username.toLowerCase();
  const limitKey = `${clientAddress(request)}:${identity}`;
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

  const authenticated = await authenticateUser(identity, parsed.data.password);
  if (!authenticated) {
    recordLoginFailure(limitKey);
    return NextResponse.json(
      { erro: "Usuário ou senha incorretos." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  clearLoginFailures(limitKey);
  const session = await createDatabaseSession({
    userId: authenticated.userId,
    activeTenantId: authenticated.tenantId,
    membershipId: authenticated.membershipId,
    ipHash: requestFingerprint(clientAddress(request)),
    userAgent: request.headers.get("user-agent"),
  });
  await recordLogin({
    userId: authenticated.userId,
    tenantId: authenticated.tenantId,
    successful: true,
  });

  const response = NextResponse.json(
    { usuario: authenticated.username },
    { headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: session.token,
    httpOnly: true,
    sameSite: "lax",
    secure: secureRequest(request),
    path: "/",
    maxAge: SESSION_ABSOLUTE_TTL_SECONDS,
    priority: "high",
  });
  return response;
}
