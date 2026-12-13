"use server";

import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { readAbuseReport } from "@/domain/abuse";
import { fileAbuseReport } from "@/server/abuse-reports";

export async function submitAbuseReport(form: FormData) {
  const session = await auth();
  if (!session?.user?.id) redirect("/entrar");
  const input = readAbuseReport(form);
  if (!input) redirect("/denunciar?estado=invalido");
  const submitted = await fileAbuseReport(session.user.id, input, form.get("attach") === "on");
  redirect(`/denunciar?estado=${submitted ? "enviado" : "indisponivel"}`);
}
