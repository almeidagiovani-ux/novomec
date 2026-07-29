import "server-only";

import { createHash } from "node:crypto";

import { controlDb } from "@/lib/control-db";

export async function consumeRateLimit(input: {
  action: string;
  key: string;
  limit: number;
  windowSeconds: number;
  blockSeconds?: number;
  now?: Date;
}): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const now = input.now ?? new Date();
  const keyHash = createHash("sha256").update(`${input.action}:${input.key}`).digest("hex");
  const current = await controlDb.rateLimitBucket.findUnique({ where: { keyHash } });
  if (current?.blockedUntil && current.blockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((current.blockedUntil.getTime() - now.getTime()) / 1000),
      ),
    };
  }

  const windowExpired =
    !current ||
    now.getTime() - current.windowStart.getTime() >= input.windowSeconds * 1000;
  const count = windowExpired ? 1 : (current?.count ?? 0) + 1;
  const blocked = count > input.limit;
  const blockedUntil = blocked
    ? new Date(now.getTime() + (input.blockSeconds ?? input.windowSeconds) * 1000)
    : null;

  await controlDb.rateLimitBucket.upsert({
    where: { keyHash },
    update: {
      action: input.action,
      count,
      windowStart: windowExpired ? now : current?.windowStart ?? now,
      blockedUntil,
    },
    create: {
      keyHash,
      action: input.action,
      count,
      windowStart: now,
      blockedUntil,
    },
  });
  return {
    allowed: !blocked,
    retryAfterSeconds: blocked
      ? input.blockSeconds ?? input.windowSeconds
      : 0,
  };
}
