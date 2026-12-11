export const WEB_PUSH_TITLE = "Freela Limeira";
export const WEB_PUSH_BODY = "Você tem um novo aviso. Abra o app para conferir.";
export const WEB_PUSH_PATH = "/avisos";
export const WEB_PUSH_MAX_TTL_SECONDS = 24 * 60 * 60;
export const WEB_PUSH_MAX_ATTEMPTS = 3;

export interface PushSubscriptionInput {
  endpoint: string;
  expirationTime: number | null;
  keys: { p256dh: string; auth: string };
}

const BASE64URL = /^[A-Za-z0-9_-]+$/;
const ALLOWED_ENDPOINTS = [
  (host: string) => host === "fcm.googleapis.com",
  (host: string) => host === "web.push.apple.com",
  (host: string) => host === "push.services.mozilla.com" || host.endsWith(".push.services.mozilla.com"),
  (host: string) => host === "updates.push.services.mozilla.com" || host.endsWith(".updates.push.services.mozilla.com"),
];

function validBase64Url(value: unknown, minimum: number, maximum: number) {
  return typeof value === "string" && value.length >= minimum && value.length <= maximum && BASE64URL.test(value);
}

export function validatePushSubscription(
  value: unknown,
  endpointHostAllowed: (host: string) => boolean = (host) => ALLOWED_ENDPOINTS.some((isAllowedHost) => isAllowedHost(host)),
): PushSubscriptionInput | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const keys = record.keys;
  if (!keys || typeof keys !== "object") return null;
  const keyRecord = keys as Record<string, unknown>;
  if (typeof record.endpoint !== "string" || record.endpoint.length > 2048) return null;
  let endpoint: URL;
  try { endpoint = new URL(record.endpoint); } catch { return null; }
  if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password || endpoint.port) return null;
  if (!endpointHostAllowed(endpoint.hostname.toLowerCase())) return null;
  if (!validBase64Url(keyRecord.p256dh, 80, 128) || !validBase64Url(keyRecord.auth, 16, 64)) return null;
  const expirationTime = record.expirationTime;
  if (expirationTime !== null && expirationTime !== undefined &&
    (typeof expirationTime !== "number" || !Number.isFinite(expirationTime) || expirationTime <= 0)) return null;
  return {
    endpoint: endpoint.toString(),
    expirationTime: typeof expirationTime === "number" ? expirationTime : null,
    keys: { p256dh: keyRecord.p256dh as string, auth: keyRecord.auth as string },
  };
}

export function makeGenericPushPayload() {
  return Object.freeze({ title: WEB_PUSH_TITLE, body: WEB_PUSH_BODY, url: WEB_PUSH_PATH });
}

export function nextPushAttempt(attempts: number, now: Date) {
  const nextAttempts = attempts + 1;
  if (nextAttempts >= WEB_PUSH_MAX_ATTEMPTS) return { attempts: nextAttempts, exhausted: true, availableAt: null };
  const delayMs = nextAttempts === 1 ? 60_000 : 5 * 60_000;
  return { attempts: nextAttempts, exhausted: false, availableAt: new Date(now.getTime() + delayMs) };
}
