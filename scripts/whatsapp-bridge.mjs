import { randomUUID, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { rm } from "node:fs/promises";
import { resolve } from "node:path";

import dotenv from "dotenv";
import express from "express";
import QRCode from "qrcode";
import WhatsAppWeb from "whatsapp-web.js";

const { Client, LocalAuth } = WhatsAppWeb;

dotenv.config({ path: resolve(process.cwd(), ".env.local") });
dotenv.config({ path: resolve(process.cwd(), ".env") });

const port = 3101;
const authRoot = resolve(process.cwd(), ".data", "whatsapp-web");
const chromePath =
  process.env.NOVOMEC_CHROME_PATH?.trim() ||
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const secret = process.env.NOVOMEC_WHATSAPP_BRIDGE_SECRET?.trim();
const tenantPattern = /^[A-Za-z0-9_-]{8,80}$/;

if (!secret || secret.length < 32) {
  throw new Error("NOVOMEC_WHATSAPP_BRIDGE_SECRET ausente ou muito curto.");
}
if (!existsSync(chromePath)) {
  throw new Error(`Google Chrome nao encontrado em ${chromePath}.`);
}

mkdirSync(authRoot, { recursive: true });
const sessions = new Map();

function initialRuntime() {
  return {
    state: "desconectado",
    qrDataUrl: null,
    qrExpiresAt: null,
    qrAttempt: 0,
    phone: null,
    name: null,
    error: null,
    protocolVersion: null,
    lastDisconnectCode: null,
    lastDisconnectAt: null,
    lastDisconnectMessage: null,
    updatedAt: new Date().toISOString(),
  };
}

function tenantIdFrom(request) {
  const tenantId = request.header("x-novomec-tenant-id")?.trim() ?? "";
  return tenantPattern.test(tenantId) ? tenantId : null;
}

function authDirectory(tenantId) {
  return resolve(authRoot, `session-${tenantId}`);
}

function sessionFor(tenantId) {
  let session = sessions.get(tenantId);
  if (!session) {
    session = {
      tenantId,
      runtime: initialRuntime(),
      client: null,
      connecting: false,
      desired: false,
      generation: 0,
      reconnectTimer: null,
    };
    sessions.set(tenantId, session);
    if (existsSync(authDirectory(tenantId))) {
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

function safeMessage(value) {
  const message = value instanceof Error ? value.message : String(value ?? "");
  return message.replace(/[\r\n]+/g, " ").slice(0, 240) || null;
}

function clearReconnect(session) {
  clearTimeout(session.reconnectTimer);
  session.reconnectTimer = null;
}

function diagnostic(session, event, values = {}) {
  process.stdout.write(
    `${JSON.stringify({
      event,
      tenantId: session.tenantId,
      at: new Date().toISOString(),
      ...values,
    })}\n`,
  );
}

async function removeTenantAuth(session) {
  await rm(authDirectory(session.tenantId), {
    recursive: true,
    force: true,
    maxRetries: 8,
    retryDelay: 300,
  });
}

async function destroyClient(client) {
  try {
    await client?.destroy();
  } catch {
    // The browser may already be closed after a WhatsApp logout.
  }
}

function scheduleReconnect(session, delay = 3000) {
  if (!session.desired) return;
  clearReconnect(session);
  session.reconnectTimer = setTimeout(() => void connect(session), delay);
}

function connect(session) {
  if (
    session.connecting ||
    session.runtime.state === "conectado" ||
    session.runtime.state === "autenticando"
  ) {
    return;
  }
  session.desired = true;
  session.connecting = true;
  clearReconnect(session);
  const generation = ++session.generation;
  update(session, {
    state: "conectando",
    qrDataUrl: null,
    qrExpiresAt: null,
    error: null,
  });

  const client = new Client({
    authStrategy: new LocalAuth({
      clientId: session.tenantId,
      dataPath: authRoot,
      rmMaxRetries: 8,
    }),
    authTimeoutMs: 60_000,
    qrMaxRetries: 0,
    deviceName: "Novomec",
    browserName: "Chrome",
    takeoverOnConflict: true,
    takeoverTimeoutMs: 0,
    puppeteer: {
      headless: true,
      executablePath: chromePath,
      args: [
        "--disable-dev-shm-usage",
        "--disable-gpu",
        "--disable-software-rasterizer",
        "--no-first-run",
        "--no-default-browser-check",
      ],
    },
  });
  session.client = client;
  let initializationTimer = setTimeout(async () => {
    if (
      generation !== session.generation ||
      session.runtime.state !== "conectando"
    ) {
      return;
    }
    diagnostic(session, "whatsapp_initialize_timeout");
    session.connecting = false;
    session.client = null;
    await destroyClient(client);
    update(session, {
      state: "erro",
      qrDataUrl: null,
      qrExpiresAt: null,
      error: "O WhatsApp Web demorou para responder. Tentando novamente.",
      lastDisconnectAt: new Date().toISOString(),
      lastDisconnectMessage: "Tempo limite ao abrir o WhatsApp Web.",
    });
    scheduleReconnect(session, 3000);
  }, 75_000);
  const clearInitializationTimer = () => {
    clearTimeout(initializationTimer);
    initializationTimer = null;
  };

  client.on("qr", async (qr) => {
    if (generation !== session.generation) return;
    clearInitializationTimer();
    update(session, {
      state: "aguardando_qr",
      qrDataUrl: await QRCode.toDataURL(qr, {
        width: 360,
        margin: 1,
        errorCorrectionLevel: "L",
        color: { dark: "#1f1d1b", light: "#ffffff" },
      }),
      qrExpiresAt: new Date(Date.now() + 55_000).toISOString(),
      qrAttempt: session.runtime.qrAttempt + 1,
      error: null,
    });
  });

  client.on("authenticated", () => {
    if (generation !== session.generation) return;
    clearInitializationTimer();
    update(session, {
      state: "autenticando",
      qrDataUrl: null,
      qrExpiresAt: null,
      error: null,
    });
    diagnostic(session, "whatsapp_authenticated");
  });

  client.on("ready", async () => {
    if (generation !== session.generation) return;
    clearInitializationTimer();
    session.connecting = false;
    const rawPhone = client.info?.wid?.user ?? null;
    const version = await client.getWWebVersion().catch(() => null);
    update(session, {
      state: "conectado",
      qrDataUrl: null,
      qrExpiresAt: null,
      phone: rawPhone,
      name: client.info?.pushname || "WhatsApp da oficina",
      error: null,
      protocolVersion: version,
    });
    diagnostic(session, "whatsapp_ready", { phoneSuffix: rawPhone?.slice(-4) ?? null });
  });

  client.on("auth_failure", async (message) => {
    if (generation !== session.generation) return;
    clearInitializationTimer();
    const reason = safeMessage(message) || "Falha ao autenticar no WhatsApp Web.";
    diagnostic(session, "whatsapp_auth_failure", { message: reason });
    session.connecting = false;
    session.client = null;
    await destroyClient(client);
    await removeTenantAuth(session).catch(() => undefined);
    update(session, {
      state: session.desired ? "reconectando" : "desconectado",
      qrDataUrl: null,
      qrExpiresAt: null,
      error: "A sessao foi recusada. Gerando uma nova conexao pelo WhatsApp Web.",
      lastDisconnectAt: new Date().toISOString(),
      lastDisconnectMessage: reason,
    });
    scheduleReconnect(session);
  });

  client.on("disconnected", async (reasonValue) => {
    if (generation !== session.generation) return;
    clearInitializationTimer();
    const reason = safeMessage(reasonValue) || "WhatsApp Web desconectado.";
    diagnostic(session, "whatsapp_disconnected", { message: reason });
    session.connecting = false;
    session.client = null;
    await destroyClient(client);
    if (reasonValue === "LOGOUT") {
      await removeTenantAuth(session).catch(() => undefined);
    }
    update(session, {
      state: session.desired ? "reconectando" : "desconectado",
      qrDataUrl: null,
      qrExpiresAt: null,
      phone: reasonValue === "LOGOUT" ? null : session.runtime.phone,
      error: session.desired ? "Reconectando ao WhatsApp Web." : null,
      lastDisconnectAt: new Date().toISOString(),
      lastDisconnectMessage: reason,
    });
    scheduleReconnect(session);
  });

  client.on("change_state", (state) => {
    if (generation !== session.generation) return;
    diagnostic(session, "whatsapp_state", { state: String(state) });
  });

  void client
    .initialize()
    .then(async () => {
      if (generation !== session.generation) return;
      clearInitializationTimer();
      session.connecting = false;
      const version = await client.getWWebVersion().catch(() => null);
      if (version) update(session, { protocolVersion: version });
    })
    .catch(async (error) => {
      if (generation !== session.generation) return;
      clearInitializationTimer();
      const reason = safeMessage(error) || "Falha ao abrir o WhatsApp Web.";
      diagnostic(session, "whatsapp_initialize_failure", { message: reason });
      session.connecting = false;
      session.client = null;
      await destroyClient(client);
      update(session, {
        state: "erro",
        qrDataUrl: null,
        qrExpiresAt: null,
        error: reason,
        lastDisconnectAt: new Date().toISOString(),
        lastDisconnectMessage: reason,
      });
      scheduleReconnect(session, 5000);
    });
}

async function disconnect(session) {
  session.desired = false;
  session.connecting = false;
  session.generation += 1;
  clearReconnect(session);
  const client = session.client;
  session.client = null;
  try {
    await client?.logout();
  } catch {
    await destroyClient(client);
  }
  await removeTenantAuth(session).catch(() => undefined);
  update(session, initialRuntime());
}

async function resetAndConnect(session) {
  session.desired = false;
  session.connecting = false;
  session.generation += 1;
  clearReconnect(session);
  const client = session.client;
  session.client = null;
  await destroyClient(client);
  await removeTenantAuth(session);
  update(session, initialRuntime());
  connect(session);
}

function authorized(request) {
  const supplied = request.header("x-novomec-bridge-secret") ?? "";
  const expected = Buffer.from(secret);
  const actual = Buffer.from(supplied);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

const app = express();
const asyncRoute =
  (handler) =>
  (request, response, next) =>
    Promise.resolve(handler(request, response, next)).catch(next);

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
app.post("/connect", (request, response) => {
  connect(request.novomecSession);
  response.json(request.novomecSession.runtime);
});
app.post("/reset", asyncRoute(async (request, response) => {
  await resetAndConnect(request.novomecSession);
  response.json(request.novomecSession.runtime);
}));
app.post("/disconnect", asyncRoute(async (request, response) => {
  await disconnect(request.novomecSession);
  response.json(request.novomecSession.runtime);
}));
app.post("/send", asyncRoute(async (request, response) => {
  const session = request.novomecSession;
  if (session.runtime.state !== "conectado" || !session.client) {
    return response.status(409).json({ error: "whatsapp_not_connected" });
  }
  const phone = String(request.body?.phone ?? "").replace(/\D/g, "");
  const text = String(request.body?.text ?? "").trim();
  if (!/^55\d{10,11}$/.test(phone) || text.length < 2 || text.length > 4000) {
    return response.status(400).json({ error: "invalid_message" });
  }
  const numberId = await session.client.getNumberId(phone);
  if (!numberId) {
    return response.status(404).json({ error: "number_not_on_whatsapp" });
  }
  const sent = await session.client.sendMessage(numberId._serialized, text, {
    linkPreview: true,
  });
  response.json({ messageId: sent?.id?.id ?? randomUUID() });
}));
app.use((error, request, response, next) => {
  if (response.headersSent) return next(error);
  const message = safeMessage(error) || "Falha interna na ponte do WhatsApp.";
  diagnostic(request.novomecSession, "whatsapp_request_failure", { message });
  response.status(502).json({ error: "whatsapp_request_failed" });
});

app.listen(port, "127.0.0.1");
