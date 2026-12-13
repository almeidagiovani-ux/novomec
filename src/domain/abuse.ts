import type { AbuseReason, AbuseTargetKind } from "../db/schema";

export const abuseReasons = {
  golpe: "Golpe",
  assedio: "Assédio",
  informacao_falsa: "Informação falsa",
  discriminacao: "Discriminação",
  outro: "Outro",
} satisfies Record<AbuseReason, string>;

export const abuseKinds = { vaga: "Vaga", perfil: "Perfil", conversa: "Conversa", relato: "Relato" } satisfies Record<AbuseTargetKind, string>;
export const expectedAction = { vaga: "ocultar_vaga", perfil: "suspender_conta", conversa: "encerrar_conversa", relato: "invalidar_relato" } as const;
export const moderationActionLabel = {
  ocultar_vaga: "Ocultar vaga",
  suspender_conta: "Suspender conta",
  encerrar_conversa: "Encerrar conversa",
  invalidar_relato: "Retirar relato",
};

export function isRecordId(value: string) {
  return /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
}

export function readAbuseReport(form: FormData) {
  const kind = form.get("kind");
  const id = form.get("id");
  const reason = form.get("reason");
  const details = form.get("details");
  if (typeof kind !== "string" || !Object.hasOwn(abuseKinds, kind) ||
      typeof id !== "string" || !isRecordId(id) ||
      typeof reason !== "string" || !Object.hasOwn(abuseReasons, reason) ||
      typeof details !== "string" || details.length > 500 || details.includes("\0")) return null;
  return { kind: kind as AbuseTargetKind, id, reason: reason as AbuseReason, details: details.trim() || null };
}

export type AbuseInput = NonNullable<ReturnType<typeof readAbuseReport>>;
