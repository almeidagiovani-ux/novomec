"use client";

import { CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import type { PublicServiceOrder } from "../types";

export function PublicApproval({
  token,
  initialOrder,
}: {
  token: string;
  initialOrder: PublicServiceOrder;
}) {
  const [order, setOrder] = useState(initialOrder);
  const [accepted, setAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const approved = order.status === "aprovada" || Boolean(order.aprovado_em);

  async function approve() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/orcamento/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aceite: true }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.erro || "Nao foi possivel confirmar.");
      setOrder(payload as PublicServiceOrder);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Nao foi possivel confirmar.");
    } finally {
      setLoading(false);
    }
  }

  if (approved) {
    return (
      <div className="rounded-md border border-success bg-success-soft p-5 text-center">
        <CheckCircle2 className="mx-auto size-9 text-success" aria-hidden="true" />
        <h2 className="mt-3 text-lg font-bold">Orçamento aprovado</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          A oficina já recebeu sua confirmação
          {order.aprovado_em
            ? ` em ${new Date(order.aprovado_em).toLocaleString("pt-BR")}.`
            : "."}
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-md border border-workflow-service/50 bg-workflow-service-soft p-4">
      <label className="flex cursor-pointer items-start gap-3 text-sm leading-5">
        <input
          type="checkbox"
          suppressHydrationWarning
          checked={accepted}
          onChange={(event) => setAccepted(event.target.checked)}
          className="mt-0.5 size-5 accent-[var(--workflow-service)]"
        />
        <span>
          Li os serviços, peças e valores apresentados e autorizo a execução deste orçamento.
        </span>
      </label>
      {error ? <p className="mt-3 text-sm font-semibold text-critical-hover">{error}</p> : null}
      <Button
        className="mt-4 h-12 w-full bg-workflow-service text-white hover:bg-workflow-service/90"
        disabled={!accepted || loading}
        onClick={approve}
      >
        {loading ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}
        Aprovar orçamento
      </Button>
      <p className="mt-3 text-center text-xs text-muted-foreground">
        A confirmação registra data, hora e dados técnicos de acesso.
      </p>
    </div>
  );
}
