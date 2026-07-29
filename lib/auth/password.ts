import argon2 from "argon2";

import { verifyPasswordHash as verifyLegacyScrypt } from "./credentials";

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 200;

export function validatePassword(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Use pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  }
  if (password.length > MAX_PASSWORD_LENGTH) return "A senha é muito longa.";
  if (!/\S/.test(password)) return "A senha não pode conter apenas espaços.";
  return null;
}

async function argon2idHash(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
    hashLength: 32,
  });
}

export async function hashPassword(password: string): Promise<string> {
  const error = validatePassword(password);
  if (error) throw new Error("invalid_password");
  return argon2idHash(password);
}

export async function upgradeVerifiedLegacyPassword(password: string): Promise<string> {
  if (!password || password.length > MAX_PASSWORD_LENGTH) {
    throw new Error("invalid_legacy_password");
  }
  return argon2idHash(password);
}

export async function verifyStoredPassword(input: {
  password: string;
  hash: string;
  algorithm: string | null;
}): Promise<boolean> {
  try {
    if (input.algorithm === "scrypt_legacy") {
      return verifyLegacyScrypt(input.password, input.hash);
    }
    if (input.algorithm === "argon2id" || input.hash.startsWith("$argon2id$")) {
      return argon2.verify(input.hash, input.password);
    }
    return false;
  } catch {
    return false;
  }
}
