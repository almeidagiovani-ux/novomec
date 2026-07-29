import "server-only";

import { randomBytes } from "node:crypto";

import { audit } from "@/features/audit/audit.service";
import { sendPasswordResetEmail } from "@/features/email/email.service";
import { consumeRateLimit } from "@/features/security/rate-limit.service";
import { controlDb } from "@/lib/control-db";
import { hashPassword, validatePassword } from "@/lib/auth/password";
import { revokeAllUserSessions, sessionTokenHash } from "@/lib/auth/session";

export async function requestPasswordReset(input: {
  identity: string;
  appUrl: string;
  ipHash: string;
}): Promise<void> {
  const identity = input.identity.trim().toLowerCase();
  const limit = await consumeRateLimit({
    action: "password_reset",
    key: `${input.ipHash}:${identity}`,
    limit: 3,
    windowSeconds: 60 * 60,
  });
  if (!limit.allowed) return;
  const user = await controlDb.user.findFirst({
    where: { OR: [{ emailNormalized: identity }, { username: identity }], status: "ACTIVE" },
  });
  if (!user || user.email.endsWith("@legacy.novomec.local")) return;
  const now = new Date();
  const token = randomBytes(32).toString("base64url");
  await controlDb.$transaction([
    controlDb.passwordChallenge.updateMany({
      where: { userId: user.id, type: "RESET", consumedAt: null },
      data: { consumedAt: now },
    }),
    controlDb.passwordChallenge.create({
      data: {
        userId: user.id,
        type: "RESET",
        tokenHash: sessionTokenHash(token),
        expiresAt: new Date(now.getTime() + 30 * 60 * 1000),
      },
    }),
  ]);
  await sendPasswordResetEmail({
    recipient: user.email,
    name: user.name,
    resetUrl: `${input.appUrl}/redefinir-senha?token=${encodeURIComponent(token)}`,
  });
  await audit({
    actorUserId: user.id,
    action: "PASSWORD_RESET_REQUESTED",
    entityType: "User",
    entityId: user.id,
  });
}

export async function resetPassword(input: { token: string; password: string }): Promise<void> {
  if (validatePassword(input.password)) throw new Error("invalid_password");
  const challenge = await controlDb.passwordChallenge.findUnique({
    where: { tokenHash: sessionTokenHash(input.token) },
  });
  const now = new Date();
  if (!challenge || challenge.type !== "RESET" || challenge.consumedAt || challenge.expiresAt <= now) {
    throw new Error("reset_token_invalid");
  }
  await controlDb.$transaction([
    controlDb.user.update({
      where: { id: challenge.userId },
      data: {
        passwordHash: await hashPassword(input.password),
        passwordAlgorithm: "argon2id",
      },
    }),
    controlDb.passwordChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: now },
    }),
  ]);
  await revokeAllUserSessions(challenge.userId);
  await audit({
    actorUserId: challenge.userId,
    action: "PASSWORD_RESET_COMPLETED",
    entityType: "User",
    entityId: challenge.userId,
  });
}
