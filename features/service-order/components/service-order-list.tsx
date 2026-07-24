"use client";

import { ChevronRight, FileText, Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import type { ServiceOrderSummary } from "../types";

export function ServiceOrderList() {
  const [orders, setOrders] = useState<ServiceOrderSummary[] | null>(null);
  useEffect(() => {
    fetch("/api/ordens-servico").then((response) => response.json()).then((data) => setOrders(data as ServiceOrderSummary[])).catch(() => setOrders([]));
  }, []);
  if (!orders) return <div className="flex min-h-48 items-center justify-center gap-2 text-muted-foreground"><Loader2 className="size-5 animate-spin" /> Carregando...</div>;
  return (
    <div className="mx-auto w-full max-w-4xl">
      <p className="text-xs font-semibold uppercase text-workflow-service">Atendimentos</p>
      <h1 className="mt-1 text-2xl font-bold">Ordens de serviço</h1>
      <p className="mt-1 text-sm text-muted-foreground">Acompanhe aprovação, execução e conclusão.</p>
      <div className="mt-6 overflow-hidden border-y border-border-subtle bg-card sm:rounded-md sm:border">
        {orders.length === 0 ? <div className="px-5 py-12 text-center"><FileText className="mx-auto size-8 text-muted-foreground" /><p className="mt-3 font-semibold">Nenhuma ordem de serviço</p><p className="mt-1 text-sm text-muted-foreground">Conclua um checklist para gerar a primeira OS.</p></div> : orders.map((order) => (
          <Link key={order.id} href={`/ordem-servico/${order.id}`} className="flex items-center gap-3 border-b border-border-subtle px-4 py-4 last:border-b-0 hover:bg-surface-elevated">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-workflow-service-soft text-workflow-service"><FileText className="size-5" /></span>
            <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><strong>{order.numero}</strong><Badge variant={order.status === "concluida" ? "success" : "critical"}>{order.status.replaceAll("_", " ")}</Badge></div><p className="mt-1 truncate text-sm font-semibold">{[order.veiculo.marca, order.veiculo.modelo].filter(Boolean).join(" ")}</p><p className="text-xs text-muted-foreground">{order.placa} · {order.quantidade_itens} itens · {money(order.total_centavos)}</p></div>
            <ChevronRight className="size-5 text-muted-foreground" />
          </Link>
        ))}
      </div>
    </div>
  );
}

function money(cents: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}
