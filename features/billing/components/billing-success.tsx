"use client";

import { CheckCircle2, Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

export function BillingSuccess({ sessionId }: { sessionId: string | null }) {
  const [active, setActive] = useState(false);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    let canceled = false;
    let attempts = 0;
    const poll = async () => {
      if (canceled) return;
      attempts += 1;
      const response = await fetch("/api/billing/status", { cache: "no-store" });
      const status = response.ok ? await response.json() : null;
      if (status?.operationalAccess) {
        setActive(true);
        setFinished(true);
        return;
      }
      if (attempts >= 15) {
        setFinished(true);
        return;
      }
      window.setTimeout(() => void poll(), 2000);
    };
    const confirm = async () => {
      if (sessionId) {
        await fetch("/api/billing/confirm-checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId }),
        }).catch(() => null);
      }
      await poll();
    };
    void confirm();
    return () => {
      canceled = true;
    };
  }, [sessionId]);

  if (active) {
    return (
      <div className="text-center">
        <CheckCircle2 className="mx-auto size-12 text-success" />
        <h1 className="mt-4 text-2xl font-bold">Pagamento confirmado</h1>
        <p className="mt-2 text-sm text-muted-foreground">Seu acesso foi restaurado.</p>
        <Button asChild className="mt-6 h-12 w-full"><Link href="/consulta">Entrar no Novomec</Link></Button>
      </div>
    );
  }
  return (
    <div className="text-center">
      {!finished ? <Loader2 className="mx-auto size-10 animate-spin text-primary" /> : null}
      <h1 className="mt-4 text-2xl font-bold">Estamos confirmando sua assinatura</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        {finished
          ? "A confirmação ainda não chegou. Seus dados estão preservados; atualize esta página em alguns instantes."
          : "A liberação acontece somente após a confirmação segura da Stripe."}
      </p>
      {finished ? <Button asChild variant="secondary" className="mt-6 w-full"><Link href="/cobranca">Voltar à cobrança</Link></Button> : null}
    </div>
  );
}
