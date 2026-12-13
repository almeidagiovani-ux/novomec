import { parseGoogleAllowedEmails } from "./google-allowlist.ts";

type AdminAccount = {
  email: string | null;
  admin: boolean;
  demo: boolean;
  suspendedAt: Date | null;
  deletedAt: Date | null;
};

export function isModerationAdmin(account: AdminAccount | undefined, configuredEmails: string | undefined) {
  if (!account?.admin || account.demo || account.suspendedAt || account.deletedAt || !account.email) return false;
  return parseGoogleAllowedEmails(configuredEmails)?.has(account.email.trim().toLowerCase()) ?? false;
}

export function readContestDecision(form: FormData) {
  const id = form.get("contestId");
  const status = form.get("decision");
  const value = form.get("reason");
  if (typeof id !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)) return null;
  if (status !== "mantido" && status !== "removido") return null;
  if (typeof value !== "string") return null;
  const reason = value.trim();
  if (reason.length < 10 || reason.length > 500 || reason.includes("\0")) return null;
  return { id, status, reason } as const;
}

export type ContestDecision = NonNullable<ReturnType<typeof readContestDecision>>;

export const moderationNoticeText = {
  mantido: "A moderação analisou a contestação e manteve o relato.",
  removido: "A moderação analisou a contestação e retirou o relato do cálculo de confiança.",
} as const;
