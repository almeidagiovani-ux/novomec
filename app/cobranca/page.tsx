import { CreditCard, ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { BillingActions } from "@/features/billing/components/billing-actions";
import { controlDb } from "@/lib/control-db";
import { sessionFromServerCookies } from "@/lib/auth/request-auth";

export default async function BillingPage() {
  const session = await sessionFromServerCookies();
  if (!session) redirect("/login?next=/cobranca");
  const billing = await controlDb.billingAccount.findUnique({
    where: { tenantId: session.activeTenantId },
  });
  const status = billing?.billingStatus ?? "NOT_STARTED";
  const statusLabel: Record<string, string> = {
    NOT_STARTED: "Pagamento necessário",
    CHECKOUT_PENDING: "Aguardando pagamento",
    INCOMPLETE: "Pagamento pendente",
    ACTIVE: "Ativa",
    PAST_DUE: "Renovação pendente",
    PAYMENT_REQUIRED: "Pagamento necessário",
    UNPAID: "Pagamento necessário",
    PAUSED: "Pausada",
    CANCELED: "Cancelada",
    ERROR: "Verificação necessária",
  };

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8 sm:py-12">
      <div className="flex items-start justify-between gap-4 border-b border-border-subtle pb-5">
        <div>
          <p className="text-xs font-semibold uppercase text-primary">Conta da oficina</p>
          <h1 className="mt-2 text-2xl font-bold">Novomec Essencial</h1>
          <p className="mt-1 text-sm text-muted-foreground">{session.tenantName}</p>
        </div>
        <CreditCard className="size-8 text-primary" />
      </div>
      <section className="py-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase text-muted-foreground">Assinatura</p>
            <p className="mt-2 text-3xl font-bold">R$ 127,00 <span className="text-sm font-medium text-muted-foreground">/ mês</span></p>
          </div>
          <Badge variant={session.operationalAccess ? "success" : "critical"}>
            {statusLabel[status] ?? status}
          </Badge>
        </div>
        <div className="mt-6 grid gap-3 border-y border-border-subtle py-4 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase text-muted-foreground">Acesso até</p>
            <p className="mt-1 font-semibold">{billing?.accessUntil ? billing.accessUntil.toLocaleDateString("pt-BR") : "Após confirmação"}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-muted-foreground">Dados da oficina</p>
            <p className="mt-1 flex items-center gap-2 font-semibold"><ShieldCheck className="size-4 text-success" /> Preservados</p>
          </div>
        </div>
        {!session.operationalAccess ? (
          <p className="mt-5 text-sm leading-6 text-muted-foreground">
            Regularize a assinatura para usar consultas, checklists e ordens de serviço. Nenhum dado será apagado.
          </p>
        ) : null}
      </section>
      <BillingActions hasCustomer={Boolean(billing?.stripeCustomerId)} />
    </main>
  );
}
