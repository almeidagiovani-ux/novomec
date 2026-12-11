import type { NextRequest } from "next/server";
import { configuredAuthOrigin, handlers } from "@/auth";
import { authRequestMatchesOrigin } from "@/domain/auth-origin";

function canonical(handler: typeof handlers.GET) {
  return (request: NextRequest) => {
    const origin = configuredAuthOrigin();
    if (!origin || !authRequestMatchesOrigin(request.headers, origin)) {
      return new Response(null, { status: 421, headers: { "Cache-Control": "no-store" } });
    }
    return handler(request);
  };
}

export const GET = canonical(handlers.GET);
export const POST = canonical(handlers.POST);
