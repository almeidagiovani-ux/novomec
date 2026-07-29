import { redirect } from "next/navigation";

import { BillingSuccess } from "@/features/billing/components/billing-success";
import { sessionFromServerCookies } from "@/lib/auth/request-auth";

export default async function BillingSuccessPage() {
  const session = await sessionFromServerCookies();
  if (!session) redirect("/login?next=/cobranca/sucesso");
  return (
    <main className="mx-auto w-full max-w-md px-4 py-12">
      <BillingSuccess />
    </main>
  );
}
