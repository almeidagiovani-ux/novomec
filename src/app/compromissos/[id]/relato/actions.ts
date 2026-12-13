"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { answerPendingPayment, contestReport, submitReport } from "@/server/trust";

const FIELDS = ["attendance", "punctuality", "asAgreed", "payment", "paymentDueDate", "functionAsAnnounced", "conditionsRespected", "privateComment"] as const;

function idFrom(formData: FormData) {
  const value = formData.get("commitmentId");
  return typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value) ? value : "";
}

function back(id: string, params: Record<string, string>): never {
  redirect(`/compromissos/${id}/relato?${new URLSearchParams(params).toString()}`);
}

export async function submitReportAction(formData: FormData) {
  const session = await auth();
  if (!session?.user?.id) redirect("/entrar");
  const id = idFrom(formData);
  if (!id) redirect("/compromissos");
  const raw: Record<string, unknown> = {};
  for (const field of FIELDS) raw[field] = formData.get(field) ?? undefined;
  const result = await submitReport(session.user.id, id, raw);
  revalidatePath("/compromissos");
  revalidatePath("/conta");
  if (!result.ok) back(id, { erro: Object.keys(result.errors).join(",") });
  back(id, { enviado: "1" });
}

export async function answerPaymentAction(formData: FormData) {
  const session = await auth();
  if (!session?.user?.id) redirect("/entrar");
  const id = idFrom(formData);
  if (!id) redirect("/compromissos");
  const result = await answerPendingPayment(session.user.id, id, formData.get("payment"));
  revalidatePath("/compromissos");
  if (!result.ok) back(id, { erro: "paymentAnswer" });
  back(id, { pagamento: "1" });
}

export async function contestReportAction(formData: FormData) {
  const session = await auth();
  if (!session?.user?.id) redirect("/entrar");
  const id = idFrom(formData);
  if (!id) redirect("/compromissos");
  const result = await contestReport(session.user.id, id, formData.get("reason"));
  revalidatePath("/compromissos");
  if (!result.ok) back(id, { erro: "reason" });
  back(id, { contestado: "1" });
}
