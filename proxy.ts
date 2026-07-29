import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { SESSION_COOKIE_NAME } from "@/lib/auth/session";

const PUBLIC_PATHS = new Set([
  "/",
  "/login",
  "/cadastro",
  "/ativar",
  "/criar-senha",
  "/recuperar-senha",
  "/redefinir-senha",
  "/api/auth/login",
  "/api/auth/logout",
  "/api/registration",
  "/api/activation/verify",
  "/api/activation/resend",
  "/api/password/setup",
  "/api/password/forgot",
  "/api/password/reset",
  "/api/dev/mailbox",
  "/api/stripe/webhook",
]);

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (
    PUBLIC_PATHS.has(pathname) ||
    pathname.startsWith("/orcamento/") ||
    pathname.startsWith("/api/orcamento/") ||
    pathname.startsWith("/dev/mailbox")
  ) {
    return NextResponse.next();
  }
  if (request.cookies.has(SESSION_COOKIE_NAME)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { erro: "Autenticação necessária." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|images|favicon.ico|icon.svg|robots.txt|sitemap.xml).*)",
  ],
};
