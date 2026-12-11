"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import type { NotificationActionState } from "@/domain/notification-focus";
import { markAllNotificationsReadForUser, markNotificationReadForUser } from "@/server/internal-notifications";

export async function markNoticeReadAction(_previousState: NotificationActionState, formData: FormData): Promise<NotificationActionState> {
  void _previousState;
  const session = await auth();
  if (!session?.user?.id) redirect("/entrar");
  const id = formData.get("notificationId");
  if (typeof id !== "string") return { status: "error", scope: "single", message: "Não foi possível atualizar esse aviso. Recarregue a página e tente novamente." };
  const updated = await markNotificationReadForUser(session.user.id, id);
  if (!updated) return { status: "error", scope: "single", notificationId: id, message: "Esse aviso já foi atualizado ou não está disponível para esta conta." };
  revalidatePath("/avisos");
  return { status: "success", scope: "single", notificationId: id, message: "Aviso marcado como lido." };
}

export async function markAllNoticesReadAction(_previousState: NotificationActionState): Promise<NotificationActionState> {
  void _previousState;
  const session = await auth();
  if (!session?.user?.id) redirect("/entrar");
  await markAllNotificationsReadForUser(session.user.id);
  revalidatePath("/avisos");
  return { status: "success", scope: "all", message: "Todos os avisos foram marcados como lidos." };
}
