"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { closeVacancyForUser, createVacancyForUser, expressInterestForUser, isVacancyId, withdrawInterestForUser } from "@/server/vacancies";
import { selectCandidateForOwner } from "@/server/commitments";
import type { VacancyFormState } from "./vacancy-form";

function textValue(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function createVacancyAction(_previous: VacancyFormState, formData: FormData): Promise<VacancyFormState> {
  const session = await auth();
  if (!session?.user?.id) return { errors: { account: "Entre para publicar uma vaga." } };
  const draft = {
    title: textValue(formData, "title"),
    type: textValue(formData, "type"),
    functionSlug: textValue(formData, "functionSlug"),
    description: textValue(formData, "description"),
    workDate: textValue(formData, "workDate"),
    startsAt: textValue(formData, "startsAt"),
    endsAt: textValue(formData, "endsAt"),
    endsNextDay: formData.get("endsNextDay") === "on",
    amount: textValue(formData, "amount"),
    closesOn: textValue(formData, "closesOn"),
    publishWorkplaceAddress: formData.get("publishWorkplaceAddress") === "on",
    latitude: textValue(formData, "latitude"),
    longitude: textValue(formData, "longitude"),
  };
  let result: Awaited<ReturnType<typeof createVacancyForUser>>;
  try {
    result = await createVacancyForUser(session.user.id, draft);
  } catch {
    return { errors: { form: "Não foi possível publicar agora. Seus dados foram mantidos; tente novamente em instantes." }, draft };
  }
  if (!result.ok) {
    return { errors: result.errors, draft };
  }
  revalidatePath("/vagas");
  revalidatePath("/vagas/minhas");
  redirect("/vagas?publicada=1");
}

export async function closeVacancyAction(formData: FormData) {
  const session = await auth();
  const id = textValue(formData, "vacancyId");
  if (!session?.user?.id || !id) redirect("/entrar");
  await closeVacancyForUser(session.user.id, id);
  revalidatePath("/vagas");
  revalidatePath("/vagas/minhas");
  redirect("/vagas?cancelada=1");
}

export async function expressInterestAction(formData: FormData) {
  const session = await auth();
  const vacancyId = textValue(formData, "vacancyId");
  if (!session?.user?.id) redirect("/entrar");
  if (!isVacancyId(vacancyId)) redirect("/vagas");
  let result: Awaited<ReturnType<typeof expressInterestForUser>>;
  try {
    result = await expressInterestForUser(session.user.id, vacancyId);
  } catch {
    redirect(`/vagas/${vacancyId}?erro=interesse-indisponivel`);
  }
  if (!result.ok) {
    const error = "code" in result && result.code === "rate" ? "limite-interesse" : "interesse";
    redirect(`/vagas/${vacancyId}?erro=${error}`);
  }
  revalidatePath("/vagas");
  revalidatePath(`/vagas/${vacancyId}`);
  redirect(`/vagas/${vacancyId}?interesse=enviado`);
}

export async function withdrawInterestAction(formData: FormData) {
  const session = await auth();
  const vacancyId = textValue(formData, "vacancyId");
  if (!session?.user?.id) redirect("/entrar");
  const withdrawn = await withdrawInterestForUser(session.user.id, vacancyId);
  revalidatePath("/vagas");
  revalidatePath(`/vagas/${vacancyId}`);
  if (!withdrawn) redirect(`/vagas/${vacancyId}?erro=retirada`);
  redirect(`/vagas/${vacancyId}?interesse=retirado`);
}

export async function selectCandidateAction(formData: FormData) {
  const session = await auth();
  const vacancyId = textValue(formData, "vacancyId");
  const interestId = textValue(formData, "interestId");
  if (!session?.user?.id) redirect("/entrar");
  if (!vacancyId) redirect("/vagas/minhas");

  let result: Awaited<ReturnType<typeof selectCandidateForOwner>>;
  try {
    result = await selectCandidateForOwner(session.user.id, vacancyId, interestId);
  } catch {
    redirect(`/vagas/minhas/${vacancyId}/candidaturas?erro=selecao`);
  }
  revalidatePath("/vagas");
  revalidatePath("/vagas/minhas");
  revalidatePath(`/vagas/minhas/${vacancyId}/candidaturas`);
  revalidatePath("/vagas/interesses");
  revalidatePath("/compromissos");
  if (!result.ok) redirect(`/vagas/minhas/${vacancyId}/candidaturas?erro=selecao`);
  redirect("/compromissos?selecionado=1");
}
