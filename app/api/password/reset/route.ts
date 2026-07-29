import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { resetPassword } from "@/features/auth/password-reset.service";
import { validMutationOrigin } from "@/lib/auth/request-auth";

const schema = z.object({
  token: z.string().min(40).max(100),
  password: z.string().min(12).max(200),
});

export async function POST(request: NextRequest) {
  if (!validMutationOrigin(request)) return NextResponse.json({ erro: "Origem inválida." }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ erro: "Senha inválida." }, { status: 400 });
  try {
    await resetPassword(parsed.data);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ erro: "Este link expirou ou já foi utilizado." }, { status: 410 });
  }
}
