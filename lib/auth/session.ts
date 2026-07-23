import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE_NAME = "novomec_session";
export const SESSION_TTL_SECONDS = 12 * 60 * 60;

export type AuthSession = {
  username: string;
  issuedAt: number;
  expiresAt: number;
};

type SessionPayload = {
  sub: string;
  iat: number;
  exp: number;
  v: 1;
};

function authSecret(): string | null {
  const value = process.env.NOVOMEC_AUTH_SECRET?.trim();
  return value && value.length >= 32 ? value : null;
}

function signatureFor(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function signaturesMatch(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
}

export function isAuthSessionConfigured(): boolean {
  return authSecret() !== null && Boolean(process.env.NOVOMEC_AUTH_USERS_B64?.trim());
}

export function createSessionToken(
  username: string,
  now = Date.now(),
  ttlSeconds = SESSION_TTL_SECONDS,
): string {
  const secret = authSecret();
  if (!secret) throw new Error("auth_secret_not_configured");

  const issuedAt = Math.floor(now / 1000);
  const payload: SessionPayload = {
    sub: username,
    iat: issuedAt,
    exp: issuedAt + ttlSeconds,
    v: 1,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${signatureFor(encoded, secret)}`;
}

export function verifySessionToken(
  token: string | null | undefined,
  now = Date.now(),
): AuthSession | null {
  const secret = authSecret();
  if (!secret || !token) return null;

  const [encoded, signature, extra] = token.split(".");
  if (!encoded || !signature || extra) return null;
  if (!signaturesMatch(signatureFor(encoded, secret), signature)) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as Partial<SessionPayload>;
    const current = Math.floor(now / 1000);
    if (
      payload.v !== 1 ||
      typeof payload.sub !== "string" ||
      !/^[a-z0-9._-]{2,40}$/.test(payload.sub) ||
      typeof payload.iat !== "number" ||
      typeof payload.exp !== "number" ||
      payload.iat > current + 60 ||
      payload.exp <= current
    ) {
      return null;
    }
    return {
      username: payload.sub,
      issuedAt: payload.iat,
      expiresAt: payload.exp,
    };
  } catch {
    return null;
  }
}
