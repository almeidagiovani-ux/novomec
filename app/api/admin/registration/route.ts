import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { startRegistration } from "@/features/registration/registration.service";
import {
  assertEmailDeliveryConfigured,
  isEmailDeliveryError,
} from "@/features/email/email.service";
import {
  clientAddress,
  requestFingerprint,
  sessionFromRequest,
  validMutationOrigin,
} from "@/lib/auth/request-auth";
import { publicApplicationUrl } from "@/lib/public-url";

const schema = z.object({
  companyName: z.string().trim().min(2).max(120),
  ownerName: z.string().trim().min(3).max(120),
  email: z.string().trim().toLowerCase().email().max(254),
  phone: z.string().trim().max(24).optional(),
  termsAccepted: z.literal(true),
  privacyAccepted: z.literal(true),
});

export async function POST(request: NextRequest) {
  if (!validMutationOrigin(request)) {
    return NextResponse.json({ erro: "Origem inválida." }, { status: 403 });
  }
  const session = await sessionFromRequest(request);
  if (!session || session.platformRole !== "PLATFORM_ADMIN") {
    return NextResponse.json({ erro: "Acesso não autorizado." }, { status: 403 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ erro: "Revise os dados do cadastro." }, { status: 400 });
  }
  try {
    assertEmailDeliveryConfigured();
    const result = await startRegistration({
      ...parsed.data,
      source: "ADMIN",
      ipHash: requestFingerprint(clientAddress(request)),
      userAgent: request.headers.get("user-agent"),
      appUrl: publicApplicationUrl(request),
    });
    return NextResponse.json(result);
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (isEmailDeliveryError(error)) {
      return NextResponse.json(
        {
          erro:
            "O envio de e-mail ainda não está configurado. Tente novamente mais tarde.",
        },
        { status: 503 },
      );
    }
    return NextResponse.json(
      {
        erro:
          code === "registration_rate_limited"
            ? "Muitas solicitações. Aguarde antes de tentar novamente."
            : "Este e-mail já está cadastrado ou não pode ser utilizado.",
      },
      { status: code === "registration_rate_limited" ? 429 : 409 },
    );
  }
}
