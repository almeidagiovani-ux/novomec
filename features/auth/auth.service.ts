import "server-only";

import { controlDb } from "@/lib/control-db";
import {
  upgradeVerifiedLegacyPassword,
  verifyStoredPassword,
} from "@/lib/auth/password";
import { audit } from "@/features/audit/audit.service";

export function normalizeIdentity(value: string): string {
  return value.trim().toLowerCase();
}

export async function authenticateUser(
  identityInput: string,
  password: string,
): Promise<{
  userId: string;
  username: string;
  membershipId: string;
  tenantId: string;
} | null> {
  const identity = normalizeIdentity(identityInput);
  const user = await controlDb.user.findFirst({
    where: {
      OR: [{ emailNormalized: identity }, { username: identity }],
      status: "ACTIVE",
    },
    include: {
      memberships: {
        include: { tenant: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!user?.passwordHash || !user.memberships.length) return null;
  const valid = await verifyStoredPassword({
    password,
    hash: user.passwordHash,
    algorithm: user.passwordAlgorithm,
  });
  if (!valid) return null;

  if (user.passwordAlgorithm === "scrypt_legacy") {
    await controlDb.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await upgradeVerifiedLegacyPassword(password),
        passwordAlgorithm: "argon2id",
      },
    });
  }

  const membership = user.memberships.find((item) => item.tenant.status !== "ARCHIVED");
  if (!membership) return null;
  return {
    userId: user.id,
    username: user.username ?? user.emailNormalized,
    membershipId: membership.id,
    tenantId: membership.tenantId,
  };
}

export async function recordLogin(input: {
  userId: string;
  tenantId: string;
  successful: boolean;
}): Promise<void> {
  await audit({
    tenantId: input.tenantId,
    actorUserId: input.userId,
    action: input.successful ? "LOGIN_SUCCEEDED" : "LOGIN_FAILED",
    entityType: "Session",
  });
}
