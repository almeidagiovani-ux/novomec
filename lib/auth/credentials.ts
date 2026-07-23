import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);
const HASH_BYTES = 64;
const HASH_PREFIX = "s2";

type StoredUsers = {
  version: 1;
  users: Record<string, string>;
};

function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

function readStoredUsers(): StoredUsers | null {
  const encoded = process.env.NOVOMEC_AUTH_USERS_B64?.trim();
  if (!encoded) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as Partial<StoredUsers>;
    if (parsed.version !== 1 || !parsed.users || typeof parsed.users !== "object") {
      return null;
    }
    return { version: 1, users: parsed.users };
  } catch {
    return null;
  }
}

export async function createPasswordHash(
  password: string,
  salt = randomBytes(16),
): Promise<string> {
  const derived = (await scrypt(password, salt, HASH_BYTES)) as Buffer;
  return [
    HASH_PREFIX,
    salt.toString("base64url"),
    derived.toString("base64url"),
  ].join(".");
}

export async function verifyPasswordHash(
  password: string,
  stored: string,
): Promise<boolean> {
  const [prefix, encodedSalt, encodedHash, extra] = stored.split(".");
  if (prefix !== HASH_PREFIX || !encodedSalt || !encodedHash || extra) return false;
  try {
    const salt = Buffer.from(encodedSalt, "base64url");
    const expected = Buffer.from(encodedHash, "base64url");
    const actual = (await scrypt(password, salt, expected.length)) as Buffer;
    return (
      expected.length === actual.length &&
      expected.length === HASH_BYTES &&
      timingSafeEqual(expected, actual)
    );
  } catch {
    return false;
  }
}

export async function verifyCredentials(
  usernameInput: string,
  password: string,
): Promise<{ username: string } | null> {
  const username = normalizeUsername(usernameInput);
  const stored = readStoredUsers()?.users[username];
  if (!stored || !password) return null;
  return (await verifyPasswordHash(password, stored)) ? { username } : null;
}
