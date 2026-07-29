import "server-only";

import { redirect } from "next/navigation";

import type { AuthSession } from "@/lib/auth/session";
import { sessionFromServerCookies } from "@/lib/auth/request-auth";

export async function requireAuthenticatedPage(): Promise<AuthSession> {
  const session = await sessionFromServerCookies();
  if (!session) redirect("/login");
  return session;
}

export async function requireOperationalPage(): Promise<AuthSession> {
  const session = await requireAuthenticatedPage();
  if (!session.operationalAccess) redirect("/cobranca");
  return session;
}

export async function requirePlatformAdminPage(): Promise<AuthSession> {
  const session = await requireAuthenticatedPage();
  if (session.platformRole !== "PLATFORM_ADMIN") redirect("/consulta");
  return session;
}
