export type ComposerActionResult = {
  status: "idle" | "sent" | "error";
  code?: string;
  messageId?: string;
};

export type ComposerEffect = { handled: false } | { handled: true; focus: true; clearDraft: boolean; messageId?: string };

export function resolveComposerEffect(result: ComposerActionResult, hasOwnSubmission: boolean, previousMessageId?: string): ComposerEffect {
  if (!hasOwnSubmission) return { handled: false };
  if (result.status === "sent" && result.messageId && result.messageId !== previousMessageId) {
    return { handled: true, focus: true, clearDraft: true, messageId: result.messageId };
  }
  if (result.status === "error") return { handled: true, focus: true, clearDraft: false };
  return { handled: false };
}
