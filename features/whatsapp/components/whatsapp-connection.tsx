"use client";

import {
  CheckCircle2,
  Clock3,
  Loader2,
  MessageCircle,
  QrCode,
  RefreshCw,
  Unplug,
} from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { WhatsAppBridgeStatus } from "@/lib/whatsapp-bridge";

export function WhatsAppConnection() {
  const [status, setStatus] = useState<WhatsAppBridgeStatus | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch("/api/whatsapp", { cache: "no-store" });
    if (response.ok) setStatus((await response.json()) as WhatsAppBridgeStatus);
  }, []);

  useEffect(() => {
    const start = window.setTimeout(() => void load(), 0);
    const interval = window.setInterval(() => void load(), 2000);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(interval);
    };
  }, [load]);

  async function action(value: "connect" | "disconnect" | "reset") {
    setBusy(true);
    try {
      const response = await fetch("/api/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: value }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.erro || "Nao foi possivel atualizar.");
      setStatus(payload as WhatsAppBridgeStatus);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "WhatsApp indisponível.");
    } finally {
      setBusy(false);
    }
  }

  const connected = status?.state === "conectado";
  const connecting =
    status?.state === "conectando" ||
    status?.state === "reconectando" ||
    status?.state === "autenticando";
  const badgeLabel = connected
    ? "Conectado"
    : status?.state === "aguardando_qr"
      ? "QR disponível"
      : connecting
        ? status?.state === "autenticando"
          ? "Autenticando"
          : "Conectando"
        : "Desconectado";
  return (
    <section className="overflow-hidden rounded-md border border-border-subtle bg-card">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-success-soft text-success">
            <MessageCircle className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="font-semibold">WhatsApp da oficina</h2>
            <p className="text-xs text-muted-foreground">
              {connected
                ? `${status.name || "Conectado"} · ${status.phone || ""}`
                : status?.state === "aguardando_qr"
                  ? "Leia o QR Code com seu celular"
                  : connecting
                    ? status?.state === "autenticando"
                      ? "QR lido. Confirmando o dispositivo"
                      : "Preparando uma conexão segura"
                    : status?.error || "Conecte para enviar orçamentos"}
            </p>
          </div>
        </div>
        <Badge variant={connected ? "success" : "neutral"}>
          {badgeLabel}
        </Badge>
      </div>

      {!connected && status?.qrDataUrl ? (
        <div className="border-t border-border-subtle bg-surface-elevated p-4 text-center">
          {/* The QR is generated locally and never leaves the notebook. */}
          <Image
            src={status.qrDataUrl}
            alt="QR Code para conectar o WhatsApp da oficina"
            width={360}
            height={360}
            unoptimized
            className="mx-auto aspect-square w-full max-w-64 rounded-md bg-white p-2"
          />
          <div className="mt-3 flex items-center justify-center gap-2 text-sm font-semibold">
            <QrCode className="size-4 text-success" aria-hidden="true" />
            WhatsApp → Aparelhos conectados → Conectar aparelho
          </div>
          <div className="mt-2 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <Clock3 className="size-3.5" aria-hidden="true" />
            O QR Code e renovado automaticamente ate conectar
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="mt-2"
            disabled={busy}
            onClick={() => void action("reset")}
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
            Gerar outro QR
          </Button>
        </div>
      ) : null}

      <div className="flex justify-end border-t border-border-subtle px-4 py-3">
        {connected ? (
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => void action("disconnect")}>
            <Unplug className="size-4" /> Desconectar
          </Button>
        ) : status?.qrDataUrl ? (
          <div className="flex items-center gap-2 text-xs font-semibold text-success">
            <CheckCircle2 className="size-4" />
            QR pronto para leitura
          </div>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            disabled={busy || connecting || Boolean(status?.qrDataUrl)}
            onClick={() => void action(status?.state === "erro" ? "reset" : "connect")}
          >
            {busy || connecting ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <CheckCircle2 className="size-4" />
            )}
            {connecting ? "Gerando QR Code" : "Gerar QR Code"}
          </Button>
        )}
      </div>
    </section>
  );
}
