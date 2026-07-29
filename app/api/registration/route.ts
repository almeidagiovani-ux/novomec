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
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { erro: "Revise os dados e aceite os termos para continuar." },
      { status: 400 },
    );
  }
  try {
    assertEmailDeliveryConfigured();
    const result = await startRegistration({
      ...parsed.data,
      source: "PUBLIC",
      ipHash: requestFingerprint(clientAddress(request)),
      userAgent: request.headers.get("user-agent"),
      appUrl: publicApplicationUrl(request),
    });
    return NextResponse.json({
      ...result,
      mensagem: "Se o endereço puder ser utilizado, enviaremos as instruções.",
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "registration_rate_limited") {
      return NextResponse.json(
        { erro: "Muitas solicitações. Aguarde antes de tentar novamente." },
        { status: 429 },
      );
    }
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
      { mensagem: "Se o endereço puder ser utilizado, enviaremos as instruções." },
      { status: 202 },
    );
  }
}
