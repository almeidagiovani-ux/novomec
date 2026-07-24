"use client";

import { AlertTriangle, ChevronRight, ClipboardCheck, Loader2, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ChecklistSummary } from "../types";

export function ChecklistList() {
  const [items, setItems] = useState<ChecklistSummary[] | null>(null);

  useEffect(() => {
    fetch("/api/checklists")
      .then((response) => response.json())
      .then((data) => setItems(data as ChecklistSummary[]))
      .catch(() => setItems([]));
  }, []);

  if (!items) return <div className="flex min-h-48 items-center justify-center gap-2 text-muted-foreground"><Loader2 className="size-5 animate-spin" /> Carregando...</div>;

  return (
    <div className="mx-auto w-full max-w-4xl">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase text-primary">Atendimentos</p>
          <h1 className="mt-1 text-2xl font-bold">Checklists</h1>
          <p className="mt-1 text-sm text-muted-foreground">Retome inspeções em andamento ou consulte as concluídas.</p>
        </div>
        <Button asChild size="sm">
          <Link href="/consulta"><Plus className="size-4" /> Nova consulta</Link>
        </Button>
      </div>

      <div className="mt-6 overflow-hidden border-y border-border-subtle bg-card sm:rounded-md sm:border">
        {items.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <ClipboardCheck className="mx-auto size-8 text-muted-foreground" />
            <p className="mt-3 font-semibold">Nenhum checklist iniciado</p>
            <p className="mt-1 text-sm text-muted-foreground">Consulte uma placa para começar a inspeção.</p>
          </div>
        ) : items.map((item) => {
          const progress = item.total_itens ? Math.round((item.itens_concluidos / item.total_itens) * 100) : 0;
          return (
            <Link key={item.id} href={`/checklist/${item.id}`} className="flex items-center gap-3 border-b border-border-subtle px-4 py-4 transition-colors last:border-b-0 hover:bg-surface-elevated">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary"><ClipboardCheck className="size-5" /></span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="font-mono">{item.placa}</strong>
                  <Badge variant={item.status === "concluido" ? "success" : "recommended"}>{item.status === "concluido" ? "Concluído" : `${progress}%`}</Badge>
                  {item.itens_atencao > 0 ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-critical-hover"><AlertTriangle className="size-3" />{item.itens_atencao}</span> : null}
                </div>
                <p className="mt-1 truncate text-sm font-semibold">{[item.veiculo.marca, item.veiculo.modelo].filter(Boolean).join(" ")}</p>
                <p className="text-xs text-muted-foreground">{item.veiculo.motor || "Motor não informado"} · {new Date(item.atualizado_em).toLocaleDateString("pt-BR")}</p>
              </div>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
