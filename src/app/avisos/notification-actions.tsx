"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { markAllNoticesReadAction, markNoticeReadAction } from "@/app/avisos/actions";
import { resolveNotificationFocusTarget, type NotificationActionState } from "@/domain/notification-focus";
import styles from "./notifications.module.css";

const initialState: NotificationActionState = { status: "idle" };

function useOwnedActionFocus(state: NotificationActionState, pending: boolean) {
  const submittedByUser = useRef(false);

  useEffect(() => {
    if (!submittedByUser.current || pending) return;
    submittedByUser.current = false;
    const targetId = resolveNotificationFocusTarget(state, true, false);
    if (targetId) document.getElementById(targetId)?.focus({ preventScroll: true });
  }, [pending, state]);

  return () => { submittedByUser.current = true; };
}

export function NotificationActions({
  notificationId,
  href,
  actionLabel,
  isRead,
}: {
  notificationId: string;
  href: string;
  actionLabel: string;
  isRead: boolean;
}) {
  const [state, formAction, pending] = useActionState(markNoticeReadAction, initialState);
  const markOwnAction = useOwnedActionFocus(state, pending);

  return <>
    <div className={styles.noticeActions}>
      <Link
        className={styles.primary}
        href={href}
        id={`notice-link-${notificationId}`}
      >
        {actionLabel}
      </Link>
      {!isRead && <form action={formAction} onSubmit={markOwnAction}>
        <input type="hidden" name="notificationId" value={notificationId} />
        <button className={styles.secondary} type="submit" disabled={pending}>
          {pending ? "Atualizando…" : "Marcar como lido"}
        </button>
      </form>}
    </div>
    <p className={styles.actionStatus} role={state.status === "error" ? "alert" : "status"} aria-live="polite">
      {state.scope === "single" ? state.message : ""}
    </p>
  </>;
}

export function MarkAllNotifications({ unreadCount }: { unreadCount: number }) {
  const [state, formAction, pending] = useActionState(markAllNoticesReadAction, initialState);
  const markOwnAction = useOwnedActionFocus(state, pending);

  return <div className={styles.markAll}>
    {unreadCount > 0 && <form action={formAction} onSubmit={markOwnAction}>
      <button className={styles.secondary} type="submit" disabled={pending}>
        {pending ? "Atualizando…" : "Marcar todos como lidos"}
      </button>
    </form>}
    <p
      id="notification-mark-all-status"
      className={styles.actionStatus}
      role={state.status === "error" ? "alert" : "status"}
      aria-live="polite"
      tabIndex={-1}
    >
      {state.scope === "all" ? state.message : ""}
    </p>
  </div>;
}
