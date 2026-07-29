"use client";

import { CreditCard, ExternalLink, Loader2, RefreshCw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

async function openStripe(endpoint: string): Promise<void> {
  const response = await fetch(endpoint, { method: "POST" });
  const result = await response.json();
  if (!response.ok || !result.url) throw new Error(result.erro || "Não foi possível continuar.");
  window.location.assign(result.url);
}

export function BillingActions({ hasCustomer }: { hasCustomer: boolean }) {
  const [action, setAction] = useState<"checkout" | "portal" | null>(null);

  async function run(type: "checkout" | "portal") {
    setAction(type);
    try {
      await openStripe(type === "checkout" ? "/api/stripe/checkout" : "/api/stripe/portal");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível continuar.");
      setAction(null);
    }
  }

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <Button className="h-12" onClick={() => void run("checkout")} disabled={Boolean(action)}>
        {action === "checkout" ? <Loader2 className="size-4 animate-spin" /> : <CreditCard className="size-4" />}
        Assinar agora
      </Button>
      <Button variant="secondary" className="h-12" onClick={() => void run("portal")} disabled={Boolean(action) || !hasCustomer}>
        {action === "portal" ? <Loader2 className="size-4 animate-spin" /> : <ExternalLink className="size-4" />}
        Gerenciar pagamento
      </Button>
      <Button variant="ghost" className="sm:col-span-2" onClick={() => window.location.reload()}>
        <RefreshCw className="size-4" />
        Atualizar situação
      </Button>
    </div>
  );
}
