import { randomBytes } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const envPath = resolve(process.cwd(), ".env");
const text = readFileSync(envPath, "utf8");
if (/^NOVOMEC_WHATSAPP_BRIDGE_SECRET=.{32,}$/m.test(text)) {
  console.log("Ponte do WhatsApp ja configurada.");
  process.exit(0);
}

const secret = randomBytes(32).toString("base64url");
const line = `NOVOMEC_WHATSAPP_BRIDGE_SECRET=${secret}`;
const updated = /^NOVOMEC_WHATSAPP_BRIDGE_SECRET=.*$/m.test(text)
  ? text.replace(/^NOVOMEC_WHATSAPP_BRIDGE_SECRET=.*$/m, line)
  : `${text.trimEnd()}\n${line}\n`;
const temporary = `${envPath}.tmp`;
writeFileSync(temporary, updated, { encoding: "utf8", mode: 0o600 });
renameSync(temporary, envPath);
console.log("Ponte do WhatsApp configurada.");
