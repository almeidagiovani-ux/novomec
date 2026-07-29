import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { NextRequest, NextResponse } from "next/server";

import { controlDb } from "@/lib/control-db";

function localRequest(request: NextRequest): boolean {
  if (process.env.NODE_ENV !== "development") return false;
  if (
    request.nextUrl.protocol === "https:" ||
    request.headers.get("x-forwarded-proto") === "https"
  ) {
    return false;
  }
  const host = (
    request.headers.get("x-forwarded-host") ??
    request.headers.get("host")
  )?.split(":")[0];
  return (
    (host === "127.0.0.1" || host === "localhost") &&
    (process.env.EMAIL_PROVIDER?.trim().toLowerCase() || "local") === "local"
  );
}

export async function GET(request: NextRequest) {
  if (!localRequest(request)) return new NextResponse(null, { status: 404 });
  const messages = await controlDb.emailOutbox.findMany({
    where: { provider: "local", fileName: { not: null } },
    orderBy: { createdAt: "desc" },
    take: 30,
  });
  const result = await Promise.all(
    messages.map(async (message) => {
      try {
        const metadata = JSON.parse(
          await readFile(
            resolve(process.cwd(), "data", "dev-mail", `${message.fileName}.json`),
            "utf8",
          ),
        ) as { code?: string; activationUrl?: string; resetUrl?: string };
        return {
          id: message.id,
          recipient: message.recipientMasked,
          subject: message.subject,
          createdAt: message.createdAt,
          code: metadata.code ?? null,
          actionUrl: metadata.activationUrl ?? metadata.resetUrl ?? null,
        };
      } catch {
        return null;
      }
    }),
  );
  return NextResponse.json(result.filter(Boolean), {
    headers: { "Cache-Control": "no-store" },
  });
}
