import { randomUUID, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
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
    qrExpiresAt: null,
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

function hasRegisteredAuth(authDirectory) {
  try {
    const creds = JSON.parse(
      readFileSync(resolve(authDirectory, "creds.json"), "utf8"),
    );
    return creds?.registered === true;
  } catch {
    return false;
  }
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
      desired: false,
      generation: 0,
    };
    mkdirSync(session.authDirectory, { recursive: true });
    sessions.set(tenantId, session);
    if (hasRegisteredAuth(session.authDirectory)) {
      session.desired = true;
      update(session, { state: "reconectando" });
      setTimeout(() => void connect(session), 0);
    }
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

function resetAuthDirectory(session) {
  rmSync(session.authDirectory, { recursive: true, force: true });
  mkdirSync(session.authDirectory, { recursive: true });
}

async function connect(session) {
  if (session.connecting || session.runtime.state === "conectado") return;
  session.desired = true;
  session.connecting = true;
  clearSessionTimers(session);
  update(session, {
    state: "conectando",
    qrDataUrl: null,
    qrExpiresAt: null,
    error: null,
  });
  try {
    const version = await currentWhatsAppVersion();
    // Baileys uses the "use" prefix, but this is a Node authentication helper.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    let auth = await useMultiFileAuthState(session.authDirectory);
    if (!auth.state.creds.registered && auth.state.creds.me) {
      resetAuthDirectory(session);
      // eslint-disable-next-line react-hooks/rules-of-hooks
      auth = await useMultiFileAuthState(session.authDirectory);
    }
    const generation = ++session.generation;
    const currentSocket = makeWASocket({
      auth: auth.state,
      version,
      browser: Browsers.windows("Novomec"),
      printQRInTerminal: false,
      markOnlineOnConnect: false,
      syncFullHistory: false,
      connectTimeoutMs: 20_000,
      qrTimeout: 60_000,
      logger,
    });
    session.socket = currentSocket;
    session.connectionTimer = setTimeout(() => {
      if (session.runtime.state === "conectando") {
        update(session, {
          state: "erro",
          error: "O WhatsApp nao entregou o QR a tempo. Tente gerar novamente.",
        });
        currentSocket.end(new Error("qr_timeout"));
      }
    }, 25_000);

    currentSocket.ev.on("creds.update", auth.saveCreds);
    currentSocket.ev.on("connection.update", async (event) => {
      if (generation !== session.generation) return;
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
          qrExpiresAt: new Date(Date.now() + 55_000).toISOString(),
          error: null,
        });
      }
      if (event.connection === "open") {
        clearSessionTimers(session);
        const rawPhone = currentSocket.user?.id?.split(":")[0]?.split("@")[0] ?? null;
        update(session, {
          state: "conectado",
          qrDataUrl: null,
          qrExpiresAt: null,
          phone: rawPhone,
          name: currentSocket.user?.name ?? "WhatsApp da oficina",
          error: null,
        });
      }
      if (event.connection === "close") {
        clearTimeout(session.connectionTimer);
        session.connectionTimer = null;
        const loggedOut =
          statusCode(event.lastDisconnect?.error) === DisconnectReason.loggedOut;
        session.socket = null;
        if (loggedOut) resetAuthDirectory(session);
        update(session, {
          state: session.desired ? "reconectando" : "desconectado",
          qrDataUrl: null,
          qrExpiresAt: null,
          phone: loggedOut ? null : session.runtime.phone,
          error: loggedOut
            ? "A tentativa anterior expirou. Gerando um novo QR Code."
            : disconnectMessage(event.lastDisconnect?.error),
        });
        if (session.desired) {
          session.reconnectTimer = setTimeout(() => void connect(session), 1500);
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
  session.desired = false;
  session.generation += 1;
  clearSessionTimers(session);
  const currentSocket = session.socket;
  session.socket = null;
  try {
    await currentSocket?.logout();
  } catch {
    // Credentials are removed below even if WhatsApp is already offline.
  }
  resetAuthDirectory(session);
  update(session, initialRuntime());
}

async function resetAndConnect(session) {
  session.desired = false;
  session.generation += 1;
  clearSessionTimers(session);
  const currentSocket = session.socket;
  session.socket = null;
  try {
    currentSocket?.end(new Error("manual_qr_reset"));
  } catch {
    // A fresh local authentication state is created below.
  }
  resetAuthDirectory(session);
  update(session, initialRuntime());
  await connect(session);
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
  await connect(session);
  response.json(session.runtime);
});
app.post("/reset", async (request, response) => {
  await resetAndConnect(request.novomecSession);
  response.json(request.novomecSession.runtime);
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
