function decodeBase64Url(value: string | undefined) {
  if (!value || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    return Buffer.from(value.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  } catch {
    return null;
  }
}

export interface WebPushServerConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
  encryptionKey: Buffer;
}

export function getWebPushServerConfig(): WebPushServerConfig | null {
  if (process.env.NODE_ENV !== "production" || process.env.WEB_PUSH_ENABLED !== "true") return null;
  const publicKey = process.env.WEB_PUSH_PUBLIC_KEY;
  const privateKey = process.env.WEB_PUSH_PRIVATE_KEY;
  const subject = process.env.WEB_PUSH_SUBJECT;
  const encryptionKey = decodeBase64Url(process.env.WEB_PUSH_SUBSCRIPTION_ENCRYPTION_KEY);
  const publicBytes = decodeBase64Url(publicKey);
  const privateBytes = decodeBase64Url(privateKey);
  if (!publicKey || !privateKey || !subject || !encryptionKey || encryptionKey.length !== 32 ||
    publicBytes?.length !== 65 || privateBytes?.length !== 32 ||
    !/^(mailto:[^\s@]+@[^\s@]+|https:\/\/[^\s]+)$/.test(subject)) return null;
  return { publicKey, privateKey, subject, encryptionKey };
}

export function getWebPushPublicSettings() {
  const config = getWebPushServerConfig();
  return { enabled: Boolean(config), publicKey: config?.publicKey ?? null };
}
