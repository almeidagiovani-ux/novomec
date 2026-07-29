import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { requestPasswordReset } from "@/features/auth/password-reset.service";
import {
  clientAddress,
  requestFingerprint,
  validMutationOrigin,
} from "@/lib/auth/request-auth";
import { publicApplicationUrl } from "@/lib/public-url";

const schema = z.object({ identity: z.string().trim().min(2).max(254) });

export async function POST(request: NextRequest) {
  if (!validMutationOrigin(request)) return NextResponse.json({ erro: "Origem inválida." }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (parsed.success) {
    await requestPasswordReset({
      identity: parsed.data.identity,
      appUrl: publicApplicationUrl(request),
      ipHash: requestFingerprint(clientAddress(request)),
    });
  }
  return NextResponse.json({
    mensagem: "Se a conta existir, enviaremos as instruções de recuperação.",
  });
}
