import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { completePasswordSetup } from "@/features/auth/password-setup.service";
import { createDatabaseSession, SESSION_ABSOLUTE_TTL_SECONDS, SESSION_COOKIE_NAME } from "@/lib/auth/session";
import {
  clientAddress,
  requestFingerprint,
  secureRequest,
  validMutationOrigin,
} from "@/lib/auth/request-auth";

const schema = z.object({
  token: z.string().min(40).max(100),
  password: z.string().min(12).max(200),
});

export async function POST(request: NextRequest) {
  if (!validMutationOrigin(request)) {
    return NextResponse.json({ erro: "Origem inválida." }, { status: 403 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ erro: "Use uma senha com pelo menos 12 caracteres." }, { status: 400 });
  }
  try {
    const completed = await completePasswordSetup(parsed.data);
    const session = await createDatabaseSession({
      userId: completed.userId,
      activeTenantId: completed.tenantId,
      membershipId: completed.membershipId,
      ipHash: requestFingerprint(clientAddress(request)),
      userAgent: request.headers.get("user-agent"),
    });
    const response = NextResponse.json({ ok: true });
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
  } catch {
    return NextResponse.json(
      { erro: "Este link expirou ou já foi utilizado." },
      { status: 410 },
    );
  }
}
