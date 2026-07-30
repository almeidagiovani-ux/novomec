import { randomUUID, timingSafeEqual } from "node:crypto";
import { mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";

import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} from "@whiskeysockets/baileys";
import dotenv from "dotenv";
import express from "express";
import pino from "pino";
import QRCode from "qrcode";

dotenv.config({ path: resolve(process.cwd(), ".env.local") });
dotenv.config({ path: resolve(process.cwd(), ".env") });

const port = 3101;
const authRoot = resolve(process.cwd(), ".data", "whatsapp");
const secret = process.env.NOVOMEC_WHATSAPP_BRIDGE_SECRET?.trim();
const tenantPattern = /^[A-Za-z0-9_-]{8,80}$/;
const fallbackVersion = [2, 3000, 1032141294];
if (!secret || secret.length < 32) {
  throw new Error("NOVOMEC_WHATSAPP_BRIDGE_SECRET ausente ou muito curto.");
}

mkdirSync(authRoot, { recursive: true });
const logger = pino({ level: "silent" });
const sessions = new Map();

function initialRuntime() {
  return {
    state: "desconectado",
    qrDataUrl: null,
    phone: null,
    name: null,
    error: null,
    updatedAt: new Date().toISOString(),
  };
}

function tenantIdFrom(request) {
  const tenantId = request.header("x-novomec-tenant-id")?.trim() ?? "";
  return tenantPattern.test(tenantId) ? tenantId : null;
}

function sessionFor(tenantId) {
  let session = sessions.get(tenantId);
  if (!session) {
    session = {
      tenantId,
      authDirectory: resolve(authRoot, tenantId),
      runtime: initialRuntime(),
      socket: null,
      connecting: false,
      reconnectTimer: null,
      connectionTimer: null,
    };
    mkdirSync(session.authDirectory, { recursive: true });
    sessions.set(tenantId, session);
  }
  return session;
}

function update(session, values) {
  Object.assign(session.runtime, values, { updatedAt: new Date().toISOString() });
}

function statusCode(error) {
  return error?.output?.statusCode ?? error?.data?.statusCode ?? null;
}

function disconnectMessage(error) {
  const code = statusCode(error);
  if (code === 405) {
    return "O WhatsApp recusou esta versao de conexao. Tente gerar o QR novamente.";
  }
  return error instanceof Error && error.message
    ? `Conexao encerrada (${code ?? "sem codigo"}).`
    : null;
}

async function currentWhatsAppVersion() {
  try {
    const result = await Promise.race([
      fetchLatestBaileysVersion(),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("version_timeout")), 6000),
      ),
    ]);
    return result.version;
  } catch {
    return fallbackVersion;
  }
}

function clearSessionTimers(session) {
  clearTimeout(session.reconnectTimer);
  clearTimeout(session.connectionTimer);
  session.reconnectTimer = null;
  session.connectionTimer = null;
}

async function connect(session) {
  if (session.connecting || session.runtime.state === "conectado") return;
  session.connecting = true;
  clearSessionTimers(session);
  update(session, { state: "conectando", qrDataUrl: null, error: null });
  try {
    const version = await currentWhatsAppVersion();
    // Baileys uses the "use" prefix, but this is a Node authentication helper.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const { state, saveCreds } = await useMultiFileAuthState(session.authDirectory);
    session.socket = makeWASocket({
      auth: state,
      version,
      browser: Browsers.windows("Novomec"),
      printQRInTerminal: false,
      markOnlineOnConnect: false,
      syncFullHistory: false,
      connectTimeoutMs: 20_000,
      qrTimeout: 45_000,
      logger,
    });
    session.connectionTimer = setTimeout(() => {
      if (session.runtime.state === "conectando") {
        update(session, {
          state: "erro",
          error: "O WhatsApp nao entregou o QR a tempo. Tente gerar novamente.",
        });
        session.socket?.end(new Error("qr_timeout"));
      }
    }, 25_000);

    session.socket.ev.on("creds.update", saveCreds);
    session.socket.ev.on("connection.update", async (event) => {
      if (event.qr) {
        clearTimeout(session.connectionTimer);
        session.connectionTimer = null;
        update(session, {
          state: "aguardando_qr",
          qrDataUrl: await QRCode.toDataURL(event.qr, {
            width: 360,
            margin: 1,
            color: { dark: "#1f1d1b", light: "#f4f0e8" },
          }),
          error: null,
        });
      }
      if (event.connection === "open") {
        clearSessionTimers(session);
        const rawPhone = session.socket?.user?.id?.split(":")[0]?.split("@")[0] ?? null;
        update(session, {
          state: "conectado",
          qrDataUrl: null,
          phone: rawPhone,
          name: session.socket?.user?.name ?? "WhatsApp da oficina",
          error: null,
        });
      }
      if (event.connection === "close") {
        clearTimeout(session.connectionTimer);
        session.connectionTimer = null;
        const loggedOut =
          statusCode(event.lastDisconnect?.error) === DisconnectReason.loggedOut;
        const wasWaitingForQr = session.runtime.state === "aguardando_qr";
        session.socket = null;
        update(session, {
          state: loggedOut || wasWaitingForQr ? "desconectado" : "reconectando",
          qrDataUrl: null,
          phone: loggedOut ? null : session.runtime.phone,
          error: loggedOut
            ? "Sessao encerrada pelo WhatsApp."
            : disconnectMessage(event.lastDisconnect?.error),
        });
        if (!loggedOut && !wasWaitingForQr) {
          session.reconnectTimer = setTimeout(() => void connect(session), 4000);
        }
      }
    });
  } catch (error) {
    update(session, {
      state: "erro",
      error: error instanceof Error ? error.message : "Falha ao conectar.",
    });
  } finally {
    session.connecting = false;
  }
}

async function disconnect(session) {
  clearSessionTimers(session);
  try {
    await session.socket?.logout();
  } catch {
    // Credentials are removed below even if WhatsApp is already offline.
  }
  session.socket = null;
  rmSync(session.authDirectory, { recursive: true, force: true });
  mkdirSync(session.authDirectory, { recursive: true });
  update(session, initialRuntime());
}

function authorized(request) {
  const supplied = request.header("x-novomec-bridge-secret") ?? "";
  const expected = Buffer.from(secret);
  const actual = Buffer.from(supplied);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));
app.use((request, response, next) => {
  if (!authorized(request)) return response.status(401).json({ error: "unauthorized" });
  const tenantId = tenantIdFrom(request);
  if (!tenantId) return response.status(400).json({ error: "invalid_tenant" });
  request.novomecSession = sessionFor(tenantId);
  next();
});

app.get("/status", (request, response) =>
  response.json(request.novomecSession.runtime),
);
app.post("/connect", async (request, response) => {
  const session = request.novomecSession;
  if (session.runtime.state === "erro") await disconnect(session);
  await connect(session);
  response.json(session.runtime);
});
app.post("/disconnect", async (request, response) => {
  await disconnect(request.novomecSession);
  response.json(request.novomecSession.runtime);
});
app.post("/send", async (request, response) => {
  const session = request.novomecSession;
  if (session.runtime.state !== "conectado" || !session.socket) {
    return response.status(409).json({ error: "whatsapp_not_connected" });
  }
  const phone = String(request.body?.phone ?? "").replace(/\D/g, "");
  const text = String(request.body?.text ?? "").trim();
  if (!/^55\d{10,11}$/.test(phone) || text.length < 2 || text.length > 4000) {
    return response.status(400).json({ error: "invalid_message" });
  }
  const jid = `${phone}@s.whatsapp.net`;
  const available = await session.socket.onWhatsApp(jid);
  if (!available?.[0]?.exists) {
    return response.status(404).json({ error: "number_not_on_whatsapp" });
  }
  const sent = await session.socket.sendMessage(jid, { text });
  response.json({ messageId: sent?.key?.id ?? randomUUID() });
});

app.listen(port, "127.0.0.1");
