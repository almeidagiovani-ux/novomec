import "server-only";

import { controlDb } from "@/lib/control-db";
import { hashPassword, validatePassword } from "@/lib/auth/password";
import { sessionTokenHash } from "@/lib/auth/session";
import { audit } from "@/features/audit/audit.service";

export async function completePasswordSetup(input: {
  token: string;
  password: string;
}): Promise<{
  userId: string;
  tenantId: string;
  membershipId: string;
}> {
  const passwordError = validatePassword(input.password);
  if (passwordError) throw new Error("invalid_password");
  const challenge = await controlDb.passwordChallenge.findUnique({
    where: { tokenHash: sessionTokenHash(input.token) },
  });
  const now = new Date();
  if (
    !challenge ||
    challenge.type !== "SETUP" ||
    challenge.consumedAt ||
    challenge.expiresAt <= now
  ) {
    throw new Error("password_token_invalid");
  }
  const membership = await controlDb.tenantMembership.findFirst({
    where: { userId: challenge.userId },
    orderBy: { createdAt: "asc" },
  });
  if (!membership) throw new Error("membership_missing");

  await controlDb.$transaction([
    controlDb.user.update({
      where: { id: challenge.userId },
      data: {
        passwordHash: await hashPassword(input.password),
        passwordAlgorithm: "argon2id",
        status: "ACTIVE",
      },
    }),
    controlDb.passwordChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: now },
    }),
    controlDb.registrationIntent.updateMany({
      where: { userId: challenge.userId },
      data: { status: "PENDING_PAYMENT" },
    }),
  ]);
  await audit({
    tenantId: membership.tenantId,
    actorUserId: challenge.userId,
    action: "PASSWORD_DEFINED",
    entityType: "User",
    entityId: challenge.userId,
  });
  return {
    userId: challenge.userId,
    tenantId: membership.tenantId,
    membershipId: membership.id,
  };
}
