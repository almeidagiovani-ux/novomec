import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { controlDb } from "@/lib/control-db";
import { decideTenantAccess } from "@/features/billing/access-policy";

export const SESSION_COOKIE_NAME = "novomec_session";
export const SESSION_TTL_SECONDS = 12 * 60 * 60;
export const SESSION_ABSOLUTE_TTL_SECONDS = 7 * 24 * 60 * 60;

export type AuthSession = {
  sessionId: string;
  userId: string;
  username: string;
  name: string;
  email: string;
  platformRole: string | null;
  activeTenantId: string;
  membershipId: string;
  role: "OWNER" | "ADMIN" | "TECHNICIAN" | "VIEWER";
  tenantName: string;
  tenantStatus: string;
  billingStatus: string;
  operationalAccess: boolean;
  billingOnly: boolean;
  billingWarning: "PAST_DUE" | "CANCELING" | null;
  expiresAt: number;
};

export function sessionTokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createDatabaseSession(input: {
  userId: string;
  activeTenantId: string;
  membershipId: string;
  ipHash?: string | null;
  userAgent?: string | null;
  now?: Date;
}): Promise<{ token: string; expiresAt: Date }> {
  const now = input.now ?? new Date();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);
  await controlDb.session.create({
    data: {
      userId: input.userId,
      activeTenantId: input.activeTenantId,
      membershipId: input.membershipId,
      tokenHash: sessionTokenHash(token),
      expiresAt,
      absoluteExpiresAt: new Date(now.getTime() + SESSION_ABSOLUTE_TTL_SECONDS * 1000),
      lastSeenAt: now,
      ipHash: input.ipHash ?? null,
      userAgent: input.userAgent?.slice(0, 500) ?? null,
    },
  });
  return { token, expiresAt };
}

export async function verifySessionToken(
  token: string | null | undefined,
  now = new Date(),
): Promise<AuthSession | null> {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const record = await controlDb.session.findUnique({
    where: { tokenHash: sessionTokenHash(token) },
    include: {
      user: true,
      tenant: { include: { billing: true } },
      membership: true,
    },
  });
  if (
    !record ||
    record.revokedAt ||
    record.expiresAt <= now ||
    record.absoluteExpiresAt <= now ||
    record.user.status !== "ACTIVE" ||
    !record.tenant ||
    !record.membership ||
    record.membership.userId !== record.userId ||
    record.membership.tenantId !== record.activeTenantId
  ) {
    return null;
  }

  const access = decideTenantAccess(
    {
      tenantStatus: record.tenant.status,
      billingExempt: record.tenant.billingExempt,
      billingStatus: record.tenant.billing?.billingStatus ?? null,
      accessUntil: record.tenant.billing?.accessUntil ?? null,
    },
    now,
  );

  if (now.getTime() - record.lastSeenAt.getTime() > 5 * 60 * 1000) {
    const idleExpiry = new Date(
      Math.min(
        now.getTime() + SESSION_TTL_SECONDS * 1000,
        record.absoluteExpiresAt.getTime(),
      ),
    );
    await controlDb.session.update({
      where: { id: record.id },
      data: { lastSeenAt: now, expiresAt: idleExpiry },
    });
  }

  return {
    sessionId: record.id,
    userId: record.user.id,
    username: record.user.username ?? record.user.emailNormalized,
    name: record.user.name,
    email: record.user.email,
    platformRole: record.user.platformRole,
    activeTenantId: record.tenant.id,
    membershipId: record.membership.id,
    role: record.membership.role as AuthSession["role"],
    tenantName: record.tenant.name,
    tenantStatus: record.tenant.status,
    billingStatus: record.tenant.billing?.billingStatus ?? "NOT_STARTED",
    operationalAccess: access.operational,
    billingOnly: access.billingOnly,
    billingWarning: access.warning,
    expiresAt: Math.floor(record.expiresAt.getTime() / 1000),
  };
}

export async function revokeSessionToken(token: string | null | undefined): Promise<void> {
  if (!token) return;
  await controlDb.session.updateMany({
    where: { tokenHash: sessionTokenHash(token), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  await controlDb.session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
