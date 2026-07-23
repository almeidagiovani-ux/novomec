import { randomBytes, scrypt as scryptCallback } from "node:crypto";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { promisify } from "node:util";
import path from "node:path";

const scrypt = promisify(scryptCallback);
const root = process.cwd();
const envPath = path.resolve(root, ".env");
const temporaryPath = `${envPath}.auth.tmp`;
const entries = process.argv.slice(2);

if (entries.length === 0 || entries.some((entry) => !entry.includes("="))) {
  throw new Error("Use: node scripts/configure-local-auth.mjs usuario=senha [...]");
}

const users = {};
for (const entry of entries) {
  const separator = entry.indexOf("=");
  const username = entry.slice(0, separator).trim().toLowerCase();
  const password = entry.slice(separator + 1);
  if (!/^[a-z0-9._-]{2,40}$/.test(username) || password.length < 8) {
    throw new Error(`Credencial invalida para ${username || "usuario sem nome"}`);
  }
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  users[username] = `s2.${salt.toString("base64url")}.${hash.toString("base64url")}`;
}

const encodedUsers = Buffer.from(
  JSON.stringify({ version: 1, users }),
).toString("base64url");
let content = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";
const existingSecret = content.match(/^NOVOMEC_AUTH_SECRET=(.+)$/m)?.[1]?.trim();
const secret = existingSecret || randomBytes(48).toString("base64url");

function upsert(source, key, value) {
  const line = `${key}=${value}`;
  const pattern = new RegExp(`^${key}=.*$`, "m");
  if (pattern.test(source)) return source.replace(pattern, line);
  return `${source.trimEnd()}\n\n${line}\n`;
}

content = upsert(content, "NOVOMEC_AUTH_SECRET", secret);
content = upsert(content, "NOVOMEC_AUTH_USERS_B64", encodedUsers);
writeFileSync(temporaryPath, content, { encoding: "utf8", mode: 0o600 });
renameSync(temporaryPath, envPath);
process.stdout.write(
  `Autenticacao local configurada para: ${Object.keys(users).join(", ")}\n`,
);
