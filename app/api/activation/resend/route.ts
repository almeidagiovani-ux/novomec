import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { resendActivation } from "@/features/registration/registration.service";
import {
  assertEmailDeliveryConfigured,
  isEmailDeliveryError,
} from "@/features/email/email.service";
import { validMutationOrigin } from "@/lib/auth/request-auth";
import { publicApplicationUrl } from "@/lib/public-url";

const schema = z.object({ intentId: z.string().cuid() });

export async function POST(request: NextRequest) {
  if (!validMutationOrigin(request)) {
    return NextResponse.json({ erro: "Origem inválida." }, { status: 403 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ erro: "Cadastro inválido." }, { status: 400 });
  try {
    assertEmailDeliveryConfigured();
    const result = await resendActivation({
      intentId: parsed.data.intentId,
      appUrl: publicApplicationUrl(request),
    });
    return NextResponse.json(result);
  } catch (error) {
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
      { erro: "Não foi possível reenviar. Reinicie o cadastro." },
      { status: 409 },
    );
  }
}
