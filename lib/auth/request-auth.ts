import "server-only";

import { createHash } from "node:crypto";

import type { NextRequest } from "next/server";
import { cookies, headers } from "next/headers";

import {
  type AuthSession,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/auth/session";

export function clientAddress(request: NextRequest): string {
  return (
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "local"
  );
}

export function requestFingerprint(value: string): string {
  const secret =
    process.env.SESSION_SECRET?.trim() ||
    process.env.NOVOMEC_AUTH_SECRET?.trim() ||
    "novomec-local-fingerprint";
  return createHash("sha256").update(`${secret}:${value}`).digest("hex");
}

export function secureRequest(request: NextRequest): boolean {
  return (
    request.nextUrl.protocol === "https:" ||
    request.headers.get("x-forwarded-proto") === "https"
  );
}

export function validMutationOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host;
    const requestHost =
      request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? request.nextUrl.host;
    return originHost === requestHost;
  } catch {
    return false;
  }
}

export async function sessionFromRequest(request: NextRequest): Promise<AuthSession | null> {
  return verifySessionToken(request.cookies.get(SESSION_COOKIE_NAME)?.value);
}

export async function sessionFromServerCookies(): Promise<AuthSession | null> {
  const store = await cookies();
  return verifySessionToken(store.get(SESSION_COOKIE_NAME)?.value);
}

export async function serverRequestMetadata(): Promise<{
  ipHash: string;
  userAgent: string | null;
}> {
  const requestHeaders = await headers();
  const ip =
    requestHeaders.get("cf-connecting-ip") ??
    requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "local";
  return {
    ipHash: requestFingerprint(ip),
    userAgent: requestHeaders.get("user-agent")?.slice(0, 500) ?? null,
  };
}

export function hasTenantRole(
  session: AuthSession,
  allowed: AuthSession["role"][],
): boolean {
  return allowed.includes(session.role);
}
