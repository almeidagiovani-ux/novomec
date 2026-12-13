"use server";

import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { readContestDecision } from "@/domain/moderation";
import { canModerate, decideAbuseReport, decideContest } from "@/server/moderation";
import { isRecordId } from "@/domain/abuse";

export async function resolveContestAction(form: FormData) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/entrar");
  if (!await canModerate(userId)) notFound();
  const decision = readContestDecision(form);
  if (!decision) redirect("/admin?resultado=invalido");
  const result = await decideContest(userId, decision);
  if (result === "forbidden") notFound();
  redirect(`/admin?resultado=${result}`);
}

export async function resolveAbuseAction(form: FormData) {
  const userId = (await auth())?.user?.id;
  if (!userId) redirect("/entrar");
  if (!await canModerate(userId)) notFound();
  const id = form.get("reportId");
  const decision = form.get("decision");
  const text = form.get("reason");
  const reason = typeof text === "string" ? text.trim() : "";
  if (typeof id !== "string" || !isRecordId(id) || (decision !== "apply" && decision !== "dismiss") || reason.length < 10 || reason.length > 500 || reason.includes("\0")) {
    redirect("/admin?resultado=invalido#denuncias");
  }
  const result = await decideAbuseReport(userId, id, decision, reason);
  if (result === "forbidden") notFound();
  redirect(`/admin?resultado=${result}#denuncias`);
}
