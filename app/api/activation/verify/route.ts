import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { verifyRegistration } from "@/features/registration/registration.service";
import { validMutationOrigin } from "@/lib/auth/request-auth";

const schema = z
  .object({
    intentId: z.string().cuid(),
    code: z.string().regex(/^\d{6}$/).optional(),
    linkToken: z.string().min(40).max(100).optional(),
  })
  .refine((value) => Boolean(value.code || value.linkToken));

export async function POST(request: NextRequest) {
  if (!validMutationOrigin(request)) {
    return NextResponse.json({ erro: "Origem inválida." }, { status: 403 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ erro: "Código inválido." }, { status: 400 });
  try {
    const result = await verifyRegistration(parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const response =
      code === "activation_locked"
        ? ["Limite de tentativas atingido. Solicite um novo código.", 429]
        : code === "activation_expired"
          ? ["O código expirou. Solicite um novo.", 410]
          : code === "activation_invalid"
            ? ["Código incorreto.", 400]
            : ["Não foi possível concluir a ativação.", 409];
    return NextResponse.json({ erro: response[0] }, { status: response[1] as number });
  }
}
