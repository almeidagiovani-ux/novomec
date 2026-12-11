import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export const PHONE_CONSENT_TEST_SENTINEL = "00000000000";
export const PHONE_CONSENT_TEST_SENTINEL_UPDATED = "00000000001";

export function phoneConsentTestModeEnabled() {
  return process.env.NODE_ENV === "development"
    && process.env.DEMO_MODE === "true"
    && process.env.PHONE_CONSENT_TEST_MODE === "true";
}

export function normalizeBrazilianPhone(input: string) {
  const digits = input.replace(/\D/g, "");
  if (digits === PHONE_CONSENT_TEST_SENTINEL || digits === PHONE_CONSENT_TEST_SENTINEL_UPDATED) {
    return phoneConsentTestModeEnabled() ? `+55${digits}` : null;
  }

  const national = digits.startsWith("55") && (digits.length === 12 || digits.length === 13)
    ? digits.slice(2)
    : digits;
  if (national.length !== 10 && national.length !== 11) return null;
  const areaCode = Number(national.slice(0, 2));
  if (areaCode < 11 || areaCode > 99 || /^([0-9])\1+$/.test(national)) return null;
  return `+55${national}`;
}

export function formatBrazilianPhone(value: string) {
  const digits = value.replace(/\D/g, "");
  if (!digits.startsWith("55") || (digits.length !== 12 && digits.length !== 13)) return "";
  const areaCode = digits.slice(2, 4);
  const local = digits.slice(4);
  const formattedLocal = local.length === 9
    ? `${local.slice(0, 5)}-${local.slice(5)}`
    : `${local.slice(0, 4)}-${local.slice(4)}`;
  return `+55 (${areaCode}) ${formattedLocal}`;
}

export function maskBrazilianPhone(value: string) {
  const digits = value.replace(/\D/g, "");
  if (!digits.startsWith("55") || (digits.length !== 12 && digits.length !== 13)) return "Telefone cadastrado";
  return `+55 (${digits.slice(2, 4)}) •••••-••${digits.slice(-2)}`;
}

function encryptionKey() {
  const configured = process.env.CONTACT_PHONE_ENCRYPTION_KEY;
  if (!configured || !/^[A-Za-z0-9+/]+={0,2}$/.test(configured)) throw new Error("contact_storage_unavailable");
  const key = Buffer.from(configured, "base64");
  if (key.length !== 32) throw new Error("contact_storage_unavailable");
  return key;
}

export function encryptPhone(value: string) {
  const key = encryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), encrypted.toString("base64url")].join(".");
}

export function decryptPhone(value: string) {
  const [version, ivValue, tagValue, encryptedValue] = value.split(".");
  if (version !== "v1" || !ivValue || !tagValue || !encryptedValue) throw new Error("contact_storage_unavailable");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivValue, "base64url"));
  decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(encryptedValue, "base64url")),
    decipher.final(),
  ]);
  return plain.toString("utf8");
}
