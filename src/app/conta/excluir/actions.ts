"use server";

import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { removeAccount } from "@/server/account-removal";

export async function deleteOwnAccount(form: FormData) {
  const session = await auth();
  if (!session?.user?.id) redirect("/entrar");
  if (form.getAll("confirm").length !== 1 || form.get("confirm") !== "EXCLUIR") redirect("/conta/excluir?erro=confirmar");
  const success = await removeAccount(session.user.id).catch(() => false);
  if (!success) redirect("/conta/excluir?erro=indisponivel");
  await signOut({ redirectTo: "/entrar?conta=excluida" });
}
