"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { acceptCommitmentForWorker, cancelCommitmentByParticipant } from "@/server/commitments";

function idFrom(formData: FormData) {
  const value = formData.get("commitmentId");
  return typeof value === "string" ? value.trim() : "";
}

export async function acceptCommitmentAction(formData: FormData) {
  const session = await auth();
  const commitmentId = idFrom(formData);
  if (!session?.user?.id) redirect("/entrar");
  if (!commitmentId) redirect("/compromissos?erro=aceite");

  let result: Awaited<ReturnType<typeof acceptCommitmentForWorker>>;
  try {
    result = await acceptCommitmentForWorker(session.user.id, commitmentId);
  } catch {
    redirect("/compromissos?erro=aceite");
  }
  revalidatePath("/compromissos");
  revalidatePath("/vagas/interesses");
  revalidatePath("/vagas/minhas");
  if (!result.ok) redirect("/compromissos?erro=aceite");
  redirect("/compromissos?aceito=1");
}

export async function cancelCommitmentAction(formData: FormData) {
  const session = await auth();
  const commitmentId = idFrom(formData);
  if (!session?.user?.id) redirect("/entrar");
  if (!commitmentId) redirect("/compromissos?erro=cancelamento");

  let result: Awaited<ReturnType<typeof cancelCommitmentByParticipant>>;
  try {
    result = await cancelCommitmentByParticipant(session.user.id, commitmentId);
  } catch {
    redirect("/compromissos?erro=cancelamento");
  }
  revalidatePath("/compromissos");
  revalidatePath("/vagas/minhas");
  revalidatePath("/vagas/interesses");
  if (!result.ok) redirect("/compromissos?erro=cancelamento");
  redirect("/compromissos?cancelado=1");
}
