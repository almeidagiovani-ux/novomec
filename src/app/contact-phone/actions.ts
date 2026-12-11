"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { savePhoneConsent, type PhoneConsentContext } from "@/server/contact-phone";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function contextPath(context: PhoneConsentContext) {
  return context.kind === "conversation" ? `/conversas/${context.id}` : "/compromissos";
}

export async function savePhoneConsentAction(formData: FormData) {
  const session = await auth();
  if (!session?.user?.id) redirect("/entrar");
  const kind = formData.get("contextKind");
  const id = formData.get("contextId");
  if ((kind !== "conversation" && kind !== "commitment") || typeof id !== "string" || !UUID.test(id)) {
    redirect("/compromissos?phoneStatus=invalid_context");
  }
  const context: PhoneConsentContext = { kind, id };
  const phone = formData.get("phone");
  const result = await savePhoneConsent(
    session.user.id,
    context,
    typeof phone === "string" ? phone : "",
    formData.get("sharePhone") === "on",
  );
  const status = result.ok ? result.shared ? "shared" : "revoked" : result.code;
  const path = contextPath(context);
  revalidatePath(path);
  revalidatePath("/compromissos");
  revalidatePath("/conversas");
  redirect(`${path}?phoneStatus=${encodeURIComponent(status)}&phoneContext=${kind}-${id}`);
}
