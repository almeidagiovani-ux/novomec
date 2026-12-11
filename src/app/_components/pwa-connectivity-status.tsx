"use client";

import { useSyncExternalStore } from "react";
import styles from "./pwa-connectivity-status.module.css";

function subscribeToConnectivity(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

function getOnlineSnapshot() {
  return navigator.onLine;
}

export function PwaConnectivityStatus() {
  const online = useSyncExternalStore(subscribeToConnectivity, getOnlineSnapshot, () => true);

  if (online) return null;
  return <p className={styles.notice} role="status" aria-live="polite">
    <strong>Sem conexão.</strong> Esta tela permanece aberta, mas dados privados não são guardados para acesso offline.
  </p>;
}
