import { randomBytes, scryptSync } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const [action, rawUsername] = process.argv.slice(2);
const username = rawUsername?.trim().toLowerCase();
const password = process.env.NOVOMEC_NEW_USER_PASSWORD;

if (action !== "add" || !username || !/^[a-z0-9._-]{2,40}$/.test(username)) {
  throw new Error("Uso: novomec-user.mjs add <usuario>");
}
if (!password || password.length < 10) {
  throw new Error("Defina NOVOMEC_NEW_USER_PASSWORD com pelo menos 10 caracteres.");
}

const candidates = [".env.local", ".env"].map((file) => resolve(process.cwd(), file));
const selected = candidates
  .map((path) => ({ path, text: readFileSync(path, "utf8") }))
  .find(({ text }) => /^NOVOMEC_AUTH_USERS_B64=.+$/m.test(text));
if (!selected) throw new Error("NOVOMEC_AUTH_USERS_B64 nao encontrado.");
const envPath = selected.path;
const envText = selected.text;
const match = envText.match(/^NOVOMEC_AUTH_USERS_B64=(.+)$/m);
if (!match) throw new Error("Cadastro local de usuarios nao encontrado.");

const stored = JSON.parse(Buffer.from(match[1].trim(), "base64url").toString("utf8"));
if (stored.version !== 1 || !stored.users || typeof stored.users !== "object") {
  throw new Error("Cadastro local de usuarios invalido.");
}

const salt = randomBytes(16);
const hash = scryptSync(password, salt, 64);
stored.users[username] = `s2.${salt.toString("base64url")}.${hash.toString("base64url")}`;

const encoded = Buffer.from(JSON.stringify(stored)).toString("base64url");
const updated = envText.replace(
  /^NOVOMEC_AUTH_USERS_B64=.+$/m,
  `NOVOMEC_AUTH_USERS_B64=${encoded}`,
);
const temporaryPath = `${envPath}.tmp`;
writeFileSync(temporaryPath, updated, { encoding: "utf8", mode: 0o600 });
renameSync(temporaryPath, envPath);

console.log(`Usuario '${username}' salvo. Total de usuarios: ${Object.keys(stored.users).length}.`);
