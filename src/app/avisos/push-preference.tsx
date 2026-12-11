"use client";

import { useEffect, useState } from "react";
import styles from "./notifications.module.css";

type PushState = "checking" | "unsupported" | "disabled" | "off" | "on" | "denied" | "busy" | "error";
type PushAction = "enable" | "revoke" | null;

function toBase64UrlBytes(value: string) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
}

async function endpointHash(endpoint: string) {
  const bytes = new TextEncoder().encode(endpoint);
  const digest = await window.crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, "0")).join("");
}

async function api(action: "status" | "revoke", hash: string) {
  return fetch("/api/push/subscriptions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify({ action, endpointHash: hash }),
  });
}

export function PushPreference({ enabled, publicKey }: { enabled: boolean; publicKey: string | null }) {
  const [state, setState] = useState<PushState>(enabled ? "checking" : "disabled");
  const [pendingAction, setPendingAction] = useState<PushAction>(null);
  const [activeSubscription, setActiveSubscription] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void Promise.resolve().then(async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        if (active) setState("unsupported");
        return;
      }
      const permissionDenied = Notification.permission === "denied";
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration || !active) { if (active) setState(permissionDenied ? "denied" : "off"); return; }
      const subscription = await registration.pushManager.getSubscription();
      if (!active) return;
      if (!subscription) { setState(permissionDenied ? "denied" : "off"); return; }
      const response = await api("status", await endpointHash(subscription.endpoint));
      if (!active) return;
      const result = await response.json().catch(() => null) as { active?: boolean } | null;
      const isActive = response.ok && result?.active === true;
      setActiveSubscription(isActive);
      setState(permissionDenied ? "denied" : isActive ? "on" : "off");
    }).catch(() => { if (active) setState("error"); });
    return () => { active = false; };
  }, [enabled]);

  async function enable() {
    if (!publicKey || state === "busy") return;
    setState("busy");
    setPendingAction("enable");
    setMessage("");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        setPendingAction(null);
        setMessage(permission === "denied"
          ? "Permissão recusada. Para ativar depois, altere as notificações do site nas configurações do navegador."
          : "A permissão não foi concedida.");
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: toBase64UrlBytes(publicKey),
      });
      const response = await fetch("/api/push/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ action: "register", subscription: subscription.toJSON() }),
      });
      if (!response.ok) {
        await subscription.unsubscribe().catch(() => false);
        const result = await response.json().catch(() => null) as { message?: string } | null;
        throw new Error(result?.message ?? "Não foi possível salvar a preferência.");
      }
      setState("on");
      setActiveSubscription(true);
      setPendingAction(null);
      setMessage("Notificações ativadas neste dispositivo. Você pode revogar quando quiser.");
    } catch (error) {
      setState("error");
      setPendingAction(null);
      setMessage(error instanceof Error ? error.message : "Não foi possível ativar as notificações.");
    }
  }

  async function revoke() {
    if (state === "busy") return;
    setState("busy");
    setPendingAction("revoke");
    setMessage("");
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        const response = await api("revoke", await endpointHash(subscription.endpoint));
        if (!response.ok) throw new Error("Não foi possível revogar a inscrição. Tente novamente.");
        await subscription.unsubscribe();
      }
      setActiveSubscription(false);
      setState(Notification.permission === "denied" ? "denied" : "off");
      setPendingAction(null);
      setMessage("Notificações revogadas neste dispositivo. Seus avisos continuam em /avisos.");
    } catch {
      setState("error");
      setPendingAction(null);
      setMessage("Não foi possível revogar agora. Tente novamente.");
    }
  }

  const status = state === "checking" ? "Verificando este dispositivo…"
    : state === "unsupported" ? "Este navegador ou dispositivo não oferece suporte a notificações push."
      : state === "disabled" ? "Notificações neste dispositivo estão desligadas nesta prévia. Seus avisos continuam na caixa abaixo."
        : state === "denied" ? "A permissão está recusada no navegador. Você pode alterá-la nas configurações do site."
          : state === "on" ? "Ativadas somente neste dispositivo."
            : state === "busy" ? "Atualizando preferência…"
              : state === "error" ? "Não foi possível atualizar a preferência."
                : "Desativadas neste dispositivo.";

  return <section className={styles.pushPreference} aria-labelledby="push-preference-heading">
    <div>
      <h2 id="push-preference-heading">Notificações neste dispositivo</h2>
      <p role="status" aria-live="polite">{status}</p>
      {message && <p className={styles.actionStatus} role={state === "error" ? "alert" : "status"}>{message}</p>}
    </div>
    {enabled && state !== "unsupported" && (state === "on" || pendingAction === "revoke" || (activeSubscription && (state === "denied" || state === "error"))
      ? <button className={styles.secondary} type="button" onClick={() => void revoke()} disabled={state === "busy"}>Desativar neste dispositivo</button>
      : <button className={styles.primary} type="button" onClick={() => void enable()} disabled={state === "busy" || state === "checking" || !publicKey}>Ativar neste dispositivo</button>)}
    <p className={styles.pushHint}>A permissão só é solicitada quando você ativa. O aviso enviado é genérico e abre a caixa protegida de avisos.</p>
  </section>;
}
