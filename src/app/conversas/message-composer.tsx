"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { sendConversationMessageAction, type MessageActionState } from "@/app/conversas/actions";
import { resolveComposerEffect } from "@/domain/composer-focus";
import styles from "./conversation.module.css";

const initialState: MessageActionState = { status: "idle" };

const errorCopy: Record<string, string> = {
  unauthorized: "Sua sessão expirou. Entre novamente para enviar mensagens.",
  invalid: "Esta conversa não está disponível.",
  forbidden: "Somente as duas partes desta candidatura podem enviar mensagens.",
  inactive: "Só é possível enviar mensagens enquanto a conversa estiver aceita e aberta.",
  blocked: "O envio está bloqueado nesta conversa.",
  validation: "Escreva uma mensagem de até 2.000 caracteres, sem controles inválidos.",
  rate: "Você atingiu o limite temporário de envios. Aguarde um minuto e tente novamente.",
  error: "Não foi possível enviar. Tente novamente.",
};

export function MessageComposer({ conversationId }: { conversationId: string }) {
  const [state, formAction, pending] = useActionState(sendConversationMessageAction, initialState);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const previousMessageId = useRef<string | undefined>(undefined);
  const ownSubmission = useRef({ active: false, observedPending: false, initialState: "" });
  const focusFrame = useRef<number | null>(null);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    if (!ownSubmission.current.active) return;
    if (pending) {
      ownSubmission.current.observedPending = true;
      return;
    }
    const stateSignature = `${state.status}:${state.code ?? ""}:${state.messageId ?? ""}`;
    if (!ownSubmission.current.observedPending && ownSubmission.current.initialState === stateSignature) return;

    const effect = resolveComposerEffect(state, true, previousMessageId.current);
    ownSubmission.current.active = false;
    if (!effect.handled) return;
    if (effect.clearDraft) {
      previousMessageId.current = effect.messageId;
      setDraft("");
    }
    if (focusFrame.current !== null) cancelAnimationFrame(focusFrame.current);
    focusFrame.current = requestAnimationFrame(() => {
      textareaRef.current?.focus({ preventScroll: true });
      focusFrame.current = null;
    });
  }, [pending, state, state.code, state.messageId, state.status]);

  useEffect(() => () => {
    if (focusFrame.current !== null) cancelAnimationFrame(focusFrame.current);
  }, []);

  return <form className={styles.composer} action={formAction} aria-busy={pending} onSubmit={() => {
    ownSubmission.current = {
      active: true,
      observedPending: false,
      initialState: `${state.status}:${state.code ?? ""}:${state.messageId ?? ""}`,
    };
  }}>
    <input type="hidden" name="conversationId" value={conversationId} />
    <label htmlFor="conversation-message">Sua mensagem</label>
    <textarea
      ref={textareaRef}
      id="conversation-message"
      name="message"
      rows={3}
      maxLength={2000}
      required
      value={draft}
      onChange={(event) => setDraft(event.currentTarget.value)}
      aria-describedby="message-help message-feedback"
      placeholder="Escreva uma mensagem simples"
    />
    <div className={styles.composerFooter}>
      <p id="message-help">Até 2.000 caracteres. Texto simples; sem anexos ou formatação.</p>
      <button className={styles.primary} type="submit" disabled={pending}>{pending ? "Enviando…" : "Enviar mensagem"}</button>
    </div>
    <p id="message-feedback" className={state.status === "error" ? styles.error : styles.success} role={state.status === "error" ? "alert" : "status"} aria-live="polite">
      {state.status === "sent" ? "Mensagem enviada." : state.status === "error" ? errorCopy[state.code ?? "error"] ?? errorCopy.error : ""}
    </p>
  </form>;
}
