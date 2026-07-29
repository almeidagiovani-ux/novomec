import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

export function generateActivationCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function activationCodeHash(code: string, salt: string, pepper: string): string {
  return createHmac("sha256", pepper).update(`${salt}:${code}`).digest("hex");
}

export function activationLinkHash(token: string, pepper: string): string {
  return createHmac("sha256", pepper).update(token).digest("hex");
}

export function createActivationChallenge(pepper: string): {
  code: string;
  codeHash: string;
  codeSalt: string;
  linkToken: string;
  linkTokenHash: string;
} {
  const code = generateActivationCode();
  const codeSalt = randomBytes(16).toString("base64url");
  const linkToken = randomBytes(32).toString("base64url");
  return {
    code,
    codeSalt,
    codeHash: activationCodeHash(code, codeSalt, pepper),
    linkToken,
    linkTokenHash: activationLinkHash(linkToken, pepper),
  };
}

export function verifyActivationCode(input: {
  code: string;
  salt: string;
  expectedHash: string;
  pepper: string;
}): boolean {
  const actual = Buffer.from(activationCodeHash(input.code, input.salt, input.pepper));
  const expected = Buffer.from(input.expectedHash);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
