import "server-only";

const BRIDGE_URL = "http://127.0.0.1:3101";

export type WhatsAppBridgeStatus = {
  state:
    | "iniciando"
    | "desconectado"
    | "conectando"
    | "aguardando_qr"
    | "conectado"
    | "reconectando"
    | "erro";
  qrDataUrl: string | null;
  phone: string | null;
  name: string | null;
  error: string | null;
  updatedAt: string;
};

function headers(): HeadersInit {
  const secret = process.env.NOVOMEC_WHATSAPP_BRIDGE_SECRET?.trim();
  if (!secret) throw new Error("whatsapp_bridge_not_configured");
  return {
    "Content-Type": "application/json",
    "x-novomec-bridge-secret": secret,
  };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${BRIDGE_URL}${path}`, {
    ...init,
    headers: { ...headers(), ...init?.headers },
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

export async function getWhatsAppStatus(): Promise<WhatsAppBridgeStatus> {
  try {
    return await request<WhatsAppBridgeStatus>("/status");
  } catch {
    return {
      state: "erro",
      qrDataUrl: null,
      phone: null,
      name: null,
      error: "Ponte local do WhatsApp indisponível.",
      updatedAt: new Date().toISOString(),
    };
  }
}

export function connectWhatsApp(): Promise<WhatsAppBridgeStatus> {
  return request("/connect", { method: "POST" });
}

export function disconnectWhatsApp(): Promise<WhatsAppBridgeStatus> {
  return request("/disconnect", { method: "POST" });
}

export async function sendWhatsAppMessage(
  phone: string,
  text: string,
): Promise<{ messageId: string }> {
  return request("/send", {
    method: "POST",
    body: JSON.stringify({ phone: `55${phone.replace(/\D/g, "")}`, text }),
  });
}
