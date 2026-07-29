import "server-only";

import { createHmac, randomUUID } from "node:crypto";

import { controlDb } from "@/lib/control-db";
import {
  activationLinkHash,
  createActivationChallenge,
  verifyActivationCode,
} from "@/features/activation/activation-code";
import { sendActivationEmail } from "@/features/email/email.service";
import { audit } from "@/features/audit/audit.service";
import { provisionTenant } from "@/features/tenants/provisioning.service";
import { consumeRateLimit } from "@/features/security/rate-limit.service";
import { sessionTokenHash } from "@/lib/auth/session";

const INTENT_TTL_MS = 24 * 60 * 60 * 1000;
const CHALLENGE_TTL_MS = 15 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;

function activationPepper(): string {
  const value =
    process.env.ACTIVATION_CODE_PEPPER?.trim() ||
    process.env.NOVOMEC_AUTH_SECRET?.trim();
  if (!value || value.length < 32) throw new Error("activation_pepper_not_configured");
  return value;
}

function passwordSetupToken(challengeId: string): string {
  return createHmac("sha256", activationPepper())
    .update(`password-setup:${challengeId}`)
    .digest("base64url");
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function slugifyCompany(value: string): string {
  const base = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 42);
  return base || "oficina";
}

async function uniqueSlug(companyName: string): Promise<string> {
  const base = slugifyCompany(companyName);
  let candidate = base;
  let suffix = 1;
  while (await controlDb.tenant.findUnique({ where: { slug: candidate }, select: { id: true } })) {
    suffix += 1;
    candidate = `${base.slice(0, 36)}-${suffix}`;
  }
  return candidate;
}

async function issueChallenge(input: {
  registrationId: string;
  email: string;
  ownerName: string;
  appUrl: string;
  now?: Date;
}): Promise<void> {
  const now = input.now ?? new Date();
  const generated = createActivationChallenge(activationPepper());
  const challengeId = randomUUID();
  await controlDb.$transaction([
    controlDb.activationChallenge.updateMany({
      where: {
        registrationId: input.registrationId,
        consumedAt: null,
        invalidatedAt: null,
      },
      data: { invalidatedAt: now },
    }),
    controlDb.activationChallenge.create({
      data: {
        id: challengeId,
        registrationId: input.registrationId,
        codeHash: generated.codeHash,
        codeSalt: generated.codeSalt,
        linkTokenHash: generated.linkTokenHash,
        expiresAt: new Date(now.getTime() + CHALLENGE_TTL_MS),
        lastSentAt: now,
      },
    }),
    controlDb.registrationIntent.update({
      where: { id: input.registrationId },
      data: { status: "CODE_SENT" },
    }),
  ]);
  try {
    await sendActivationEmail({
      recipient: input.email,
      ownerName: input.ownerName,
      code: generated.code,
      activationUrl: `${input.appUrl}/ativar?intent=${encodeURIComponent(input.registrationId)}&token=${encodeURIComponent(generated.linkToken)}`,
    });
  } catch (error) {
    const failedAt = new Date();
    await controlDb.$transaction([
      controlDb.activationChallenge.update({
        where: { id: challengeId },
        data: { invalidatedAt: failedAt },
      }),
      controlDb.registrationIntent.update({
        where: { id: input.registrationId },
        data: { status: "STARTED" },
      }),
    ]);
    throw error;
  }
  await audit({
    action: "ACTIVATION_CODE_SENT",
    entityType: "RegistrationIntent",
    entityId: input.registrationId,
  });
}

export async function startRegistration(input: {
  companyName: string;
  ownerName: string;
  email: string;
  phone?: string | null;
  source: "PUBLIC" | "ADMIN";
  termsAccepted: boolean;
  privacyAccepted: boolean;
  ipHash: string;
  userAgent?: string | null;
  appUrl: string;
}): Promise<{ intentId: string; emailMasked: string }> {
  const email = normalizeEmail(input.email);
  const [emailLimit, ipLimit] = await Promise.all([
    consumeRateLimit({
      action: "registration_email",
      key: email,
      limit: 3,
      windowSeconds: 60 * 60,
    }),
    consumeRateLimit({
      action: "registration_ip",
      key: input.ipHash,
      limit: 10,
      windowSeconds: 60 * 60,
    }),
  ]);
  if (!emailLimit.allowed || !ipLimit.allowed) throw new Error("registration_rate_limited");

  const now = new Date();
  const existingUser = await controlDb.user.findUnique({
    where: { emailNormalized: email },
    select: { id: true },
  });
  if (existingUser) throw new Error("registration_unavailable");

  let intent = await controlDb.registrationIntent.findFirst({
    where: {
      emailNormalized: email,
      status: { in: ["STARTED", "CODE_SENT"] },
      expiresAt: { gt: now },
    },
    orderBy: { createdAt: "desc" },
  });
  if (!intent) {
    intent = await controlDb.registrationIntent.create({
      data: {
        companyName: input.companyName.trim(),
        ownerName: input.ownerName.trim(),
        emailNormalized: email,
        phoneNormalized: input.phone?.replace(/\D/g, "") || null,
        source: input.source,
        status: "STARTED",
        termsAcceptedAt: now,
        privacyAcceptedAt: now,
        expiresAt: new Date(now.getTime() + INTENT_TTL_MS),
        ipHash: input.ipHash,
        userAgentSummary: input.userAgent?.slice(0, 300) ?? null,
      },
    });
    await audit({
      action: "REGISTRATION_STARTED",
      entityType: "RegistrationIntent",
      entityId: intent.id,
      metadata: { source: input.source },
    });
  }

  const latest = await controlDb.activationChallenge.findFirst({
    where: { registrationId: intent.id },
    orderBy: { createdAt: "desc" },
  });
  if (!latest || now.getTime() - latest.lastSentAt.getTime() >= RESEND_COOLDOWN_MS) {
    await issueChallenge({
      registrationId: intent.id,
      email,
      ownerName: intent.ownerName,
      appUrl: input.appUrl,
      now,
    });
  }
  const [local = "", domain = "endereco.local"] = email.split("@");
  return { intentId: intent.id, emailMasked: `${local.slice(0, 2)}***@${domain}` };
}

export async function resendActivation(input: {
  intentId: string;
  appUrl: string;
}): Promise<{ retryAfterSeconds: number }> {
  const intent = await controlDb.registrationIntent.findUnique({
    where: { id: input.intentId },
  });
  if (!intent || !["STARTED", "CODE_SENT"].includes(intent.status) || intent.expiresAt <= new Date()) {
    throw new Error("activation_unavailable");
  }
  const latest = await controlDb.activationChallenge.findFirst({
    where: { registrationId: intent.id },
    orderBy: { createdAt: "desc" },
  });
  const remaining = latest
    ? Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - latest.lastSentAt.getTime())) / 1000)
    : 0;
  if (remaining > 0) return { retryAfterSeconds: remaining };
  await issueChallenge({
    registrationId: intent.id,
    email: intent.emailNormalized,
    ownerName: intent.ownerName,
    appUrl: input.appUrl,
  });
  return { retryAfterSeconds: 60 };
}

export async function verifyRegistration(input: {
  intentId: string;
  code?: string;
  linkToken?: string;
}): Promise<{ passwordToken: string | null; tenantId: string; nextUrl: string }> {
  const now = new Date();
  const intent = await controlDb.registrationIntent.findUnique({
    where: { id: input.intentId },
  });
  if (
    intent?.tenantId &&
    intent.userId &&
    intent.status === "PENDING_PASSWORD"
  ) {
    const consumedChallenge = await controlDb.activationChallenge.findFirst({
      where: { registrationId: intent.id, consumedAt: { not: null } },
      orderBy: { consumedAt: "desc" },
    });
    if (consumedChallenge) {
      const passwordToken = passwordSetupToken(consumedChallenge.id);
      const passwordChallenge = await controlDb.passwordChallenge.findUnique({
        where: { tokenHash: sessionTokenHash(passwordToken) },
      });
      if (passwordChallenge && !passwordChallenge.consumedAt && passwordChallenge.expiresAt > now) {
        return {
          passwordToken,
          tenantId: intent.tenantId,
          nextUrl: `/criar-senha?token=${encodeURIComponent(passwordToken)}`,
        };
      }
    }
  }
  if (
    intent?.tenantId &&
    ["PENDING_PAYMENT", "COMPLETED"].includes(intent.status)
  ) {
    return { passwordToken: null, tenantId: intent.tenantId, nextUrl: "/login" };
  }
  if (!intent || intent.expiresAt <= now || !["STARTED", "CODE_SENT"].includes(intent.status)) {
    throw new Error("activation_unavailable");
  }
  const challenge = await controlDb.activationChallenge.findFirst({
    where: {
      registrationId: intent.id,
      consumedAt: null,
      invalidatedAt: null,
    },
    orderBy: { createdAt: "desc" },
  });
  if (!challenge || challenge.expiresAt <= now || challenge.attempts >= MAX_ATTEMPTS) {
    throw new Error("activation_expired");
  }

  const validCode =
    input.code &&
    /^\d{6}$/.test(input.code) &&
    verifyActivationCode({
      code: input.code,
      salt: challenge.codeSalt,
      expectedHash: challenge.codeHash,
      pepper: activationPepper(),
    });
  const validLink =
    input.linkToken &&
    activationLinkHash(input.linkToken, activationPepper()) === challenge.linkTokenHash;
  if (!validCode && !validLink) {
    const attempts = challenge.attempts + 1;
    await controlDb.activationChallenge.update({
      where: { id: challenge.id },
      data: {
        attempts,
        invalidatedAt: attempts >= MAX_ATTEMPTS ? now : null,
      },
    });
    await audit({
      action: "ACTIVATION_FAILED",
      entityType: "RegistrationIntent",
      entityId: intent.id,
      metadata: { attempts },
    });
    throw new Error(attempts >= MAX_ATTEMPTS ? "activation_locked" : "activation_invalid");
  }

  const slug = await uniqueSlug(intent.companyName);
  const passwordToken = passwordSetupToken(challenge.id);
  const created = await controlDb.$transaction(async (transaction) => {
    const user = await transaction.user.create({
      data: {
        email: intent.emailNormalized,
        emailNormalized: intent.emailNormalized,
        name: intent.ownerName,
        status: "PENDING",
        emailVerifiedAt: now,
      },
    });
    const tenant = await transaction.tenant.create({
      data: {
        name: intent.companyName,
        slug,
        storageKey: randomUUID(),
        status: "PROVISIONING",
        billing: { create: { billingStatus: "NOT_STARTED" } },
      },
    });
    await transaction.tenantMembership.create({
      data: { tenantId: tenant.id, userId: user.id, role: "OWNER" },
    });
    await transaction.passwordChallenge.create({
      data: {
        userId: user.id,
        type: "SETUP",
        tokenHash: sessionTokenHash(passwordToken),
        expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
      },
    });
    await transaction.activationChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: now },
    });
    await transaction.registrationIntent.update({
      where: { id: intent.id },
      data: {
        status: "TENANT_PROVISIONING",
        verifiedAt: now,
        tenantId: tenant.id,
        userId: user.id,
      },
    });
    return { user, tenant };
  });

  await provisionTenant(created.tenant.id, { actorUserId: created.user.id });
  await controlDb.registrationIntent.update({
    where: { id: intent.id },
    data: { status: "PENDING_PASSWORD" },
  });
  await audit({
    tenantId: created.tenant.id,
    actorUserId: created.user.id,
    action: "EMAIL_VERIFIED",
    entityType: "User",
    entityId: created.user.id,
  });
  return {
    passwordToken,
    tenantId: created.tenant.id,
    nextUrl: `/criar-senha?token=${encodeURIComponent(passwordToken)}`,
  };
}
