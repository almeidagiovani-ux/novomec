import "server-only";

const BRIDGE_URL = "http://127.0.0.1:3101";

export type WhatsAppBridgeStatus = {
  state:
    | "iniciando"
    | "desconectado"
    | "conectando"
    | "aguardando_qr"
    | "autenticando"
    | "conectado"
    | "reconectando"
    | "erro";
  qrDataUrl: string | null;
  qrExpiresAt: string | null;
  qrAttempt: number;
  phone: string | null;
  name: string | null;
  error: string | null;
  protocolVersion: string | null;
  lastDisconnectCode: number | null;
  lastDisconnectAt: string | null;
  lastDisconnectMessage: string | null;
  updatedAt: string;
};

function headers(tenantId: string): HeadersInit {
  const secret = process.env.NOVOMEC_WHATSAPP_BRIDGE_SECRET?.trim();
  if (!secret) throw new Error("whatsapp_bridge_not_configured");
  return {
    "Content-Type": "application/json",
    "x-novomec-bridge-secret": secret,
    "x-novomec-tenant-id": tenantId,
  };
}

async function request<T>(tenantId: string, path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${BRIDGE_URL}${path}`, {
    ...init,
    headers: { ...headers(tenantId), ...init?.headers },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof payload.error === "string" ? payload.error : "whatsapp_bridge_unavailable",
    );
  }
  return payload as T;
}

export async function getWhatsAppStatus(tenantId: string): Promise<WhatsAppBridgeStatus> {
  try {
    return await request<WhatsAppBridgeStatus>(tenantId, "/status");
  } catch {
    return {
      state: "erro",
      qrDataUrl: null,
      qrExpiresAt: null,
      qrAttempt: 0,
      phone: null,
      name: null,
      error: "Ponte local do WhatsApp indisponível.",
      protocolVersion: null,
      lastDisconnectCode: null,
      lastDisconnectAt: null,
      lastDisconnectMessage: null,
      updatedAt: new Date().toISOString(),
    };
  }
}

export function connectWhatsApp(tenantId: string): Promise<WhatsAppBridgeStatus> {
  return request(tenantId, "/connect", { method: "POST" });
}

export function disconnectWhatsApp(tenantId: string): Promise<WhatsAppBridgeStatus> {
  return request(tenantId, "/disconnect", { method: "POST" });
}

export function resetWhatsApp(tenantId: string): Promise<WhatsAppBridgeStatus> {
  return request(tenantId, "/reset", { method: "POST" });
}

export async function sendWhatsAppMessage(
  tenantId: string,
  phone: string,
  text: string,
): Promise<{ messageId: string }> {
  return request(tenantId, "/send", {
    method: "POST",
    body: JSON.stringify({ phone: `55${phone.replace(/\D/g, "")}`, text }),
  });
}
