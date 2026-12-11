import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { validatePushSubscription, type PushSubscriptionInput } from "../domain/web-push.ts";

const VERSION = "v1";

export function hashPushEndpoint(endpoint: string) {
  return createHash("sha256").update(endpoint, "utf8").digest("hex");
}

export function encryptPushSubscription(subscription: PushSubscriptionInput, key: Buffer) {
  if (key.length !== 32) throw new Error("Invalid push encryption key.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(subscription), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${VERSION}.${Buffer.concat([iv, tag, encrypted]).toString("base64url")}`;
}

export function decryptPushSubscription(
  value: string,
  key: Buffer,
  endpointHostAllowed?: (host: string) => boolean,
): PushSubscriptionInput {
  if (key.length !== 32 || !value.startsWith(`${VERSION}.`)) throw new Error("Invalid encrypted push subscription.");
  const packed = Buffer.from(value.slice(VERSION.length + 1), "base64url");
  if (packed.length < 29 || packed.length > 3072) throw new Error("Invalid encrypted push subscription.");
  const decipher = createDecipheriv("aes-256-gcm", key, packed.subarray(0, 12));
  decipher.setAuthTag(packed.subarray(12, 28));
  const clear = Buffer.concat([decipher.update(packed.subarray(28)), decipher.final()]).toString("utf8");
  const parsed: unknown = JSON.parse(clear);
  const subscription = validatePushSubscription(parsed, endpointHostAllowed);
  if (!subscription) throw new Error("Invalid encrypted push subscription.");
  return subscription;
}
