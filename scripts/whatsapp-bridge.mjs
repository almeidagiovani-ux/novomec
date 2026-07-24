import { randomUUID, timingSafeEqual } from "node:crypto";
import { mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";

import makeWASocket, {
  Browsers,
  DisconnectReason,
  useMultiFileAuthState,
} from "@whiskeysockets/baileys";
import dotenv from "dotenv";
import express from "express";
import pino from "pino";
import QRCode from "qrcode";

dotenv.config({ path: resolve(process.cwd(), ".env.local") });
dotenv.config({ path: resolve(process.cwd(), ".env") });

const port = 3101;
const authDirectory = resolve(process.cwd(), ".data", "whatsapp");
const secret = process.env.NOVOMEC_WHATSAPP_BRIDGE_SECRET?.trim();
if (!secret || secret.length < 32) {
  throw new Error("NOVOMEC_WHATSAPP_BRIDGE_SECRET ausente ou muito curto.");
}

mkdirSync(authDirectory, { recursive: true });
const logger = pino({ level: "silent" });
const runtime = {
  state: "iniciando",
  qrDataUrl: null,
  phone: null,
  name: null,
  error: null,
  updatedAt: new Date().toISOString(),
};
let socket = null;
let connecting = false;
let reconnectTimer = null;

function update(values) {
  Object.assign(runtime, values, { updatedAt: new Date().toISOString() });
}

function statusCode(error) {
  return error?.output?.statusCode ?? error?.data?.statusCode ?? null;
}

async function connect() {
  if (connecting || runtime.state === "conectado") return;
  connecting = true;
  update({ state: "conectando", error: null });
  try {
    // Baileys uses the "use" prefix, but this is a Node authentication helper, not a React Hook.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const { state, saveCreds } = await useMultiFileAuthState(authDirectory);
    socket = makeWASocket({
      auth: state,
      browser: Browsers.windows("Novomec"),
      printQRInTerminal: false,
      markOnlineOnConnect: false,
      syncFullHistory: false,
      logger,
    });
    socket.ev.on("creds.update", saveCreds);
    socket.ev.on("connection.update", async (event) => {
      if (event.qr) {
        update({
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
        const rawPhone = socket?.user?.id?.split(":")[0]?.split("@")[0] ?? null;
        update({
          state: "conectado",
          qrDataUrl: null,
          phone: rawPhone,
          name: socket?.user?.name ?? "WhatsApp da oficina",
          error: null,
        });
      }
      if (event.connection === "close") {
        const loggedOut = statusCode(event.lastDisconnect?.error) === DisconnectReason.loggedOut;
        socket = null;
        update({
          state: loggedOut ? "desconectado" : "reconectando",
          qrDataUrl: null,
          phone: loggedOut ? null : runtime.phone,
          error: loggedOut ? "Sessao encerrada pelo WhatsApp." : null,
        });
        if (!loggedOut) {
          clearTimeout(reconnectTimer);
          reconnectTimer = setTimeout(() => void connect(), 3000);
        }
      }
    });
  } catch (error) {
    update({
      state: "erro",
      error: error instanceof Error ? error.message : "Falha ao conectar.",
    });
  } finally {
    connecting = false;
  }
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
  next();
});

app.get("/status", (_request, response) => response.json(runtime));
app.post("/connect", async (_request, response) => {
  await connect();
  response.json(runtime);
});
app.post("/disconnect", async (_request, response) => {
  clearTimeout(reconnectTimer);
  try {
    await socket?.logout();
  } catch {
    // Credentials are removed below even if WhatsApp is already offline.
  }
  socket = null;
  rmSync(authDirectory, { recursive: true, force: true });
  mkdirSync(authDirectory, { recursive: true });
  update({
    state: "desconectado",
    qrDataUrl: null,
    phone: null,
    name: null,
    error: null,
  });
  response.json(runtime);
});
app.post("/send", async (request, response) => {
  if (runtime.state !== "conectado" || !socket) {
    return response.status(409).json({ error: "whatsapp_not_connected" });
  }
  const phone = String(request.body?.phone ?? "").replace(/\D/g, "");
  const text = String(request.body?.text ?? "").trim();
  if (!/^55\d{10,11}$/.test(phone) || text.length < 2 || text.length > 4000) {
    return response.status(400).json({ error: "invalid_message" });
  }
  const jid = `${phone}@s.whatsapp.net`;
  const available = await socket.onWhatsApp(jid);
  if (!available?.[0]?.exists) {
    return response.status(404).json({ error: "number_not_on_whatsapp" });
  }
  const sent = await socket.sendMessage(jid, { text });
  response.json({ messageId: sent?.key?.id ?? randomUUID() });
});

app.listen(port, "127.0.0.1", () => {
  update({ state: "desconectado" });
  void connect();
});
