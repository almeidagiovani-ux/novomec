"use client";

import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CircleX,
  CarFront,
  FileCheck2,
  Loader2,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { PublicServiceOrder } from "../types";
import { ModernCarIllustration } from "./modern-car-illustration";

type Decision = "aprovado" | "recusado";

function money(cents: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100);
}

function vehicleName(order: PublicServiceOrder): string {
  const brand = order.veiculo.marca?.trim() ?? "";
  const model =
    order.veiculo.modelo?.trim().replace(new RegExp(`^${brand}/?`, "i"), "") ?? "";
  return [brand, model].filter(Boolean).join(" ");
}

function itemTotal(item: PublicServiceOrder["itens"][number]): number {
  return Math.round(item.quantidade * item.valor_centavos);
}

function finalLabel(status: PublicServiceOrder["status"]): string {
  if (status === "aprovada") return "Orcamento aprovado";
  if (status === "aprovada_parcialmente") return "Itens selecionados";
  if (status === "recusada") return "Orcamento recusado";
  return "Decisao registrada";
}

export function PublicApproval({
  token,
  initialOrder,
}: {
  token: string;
  initialOrder: PublicServiceOrder;
}) {
  const [order, setOrder] = useState(initialOrder);
  const [decisions, setDecisions] = useState<Record<string, Decision>>(() =>
    Object.fromEntries(
      initialOrder.itens
        .filter((item) => item.decisao_cliente)
        .map((item) => [item.id, item.decisao_cliente as Decision]),
    ),
  );
  const [current, setCurrent] = useState(0);
  const [reviewing, setReviewing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const finished = order.status !== "aguardando_aprovacao";
  const decided = Object.keys(decisions).length;
  const progress = order.itens.length ? Math.round((decided / order.itens.length) * 100) : 0;
  const approvedItems = order.itens.filter(
    (item) => decisions[item.id] === "aprovado",
  );
  const refusedItems = order.itens.filter(
    (item) => decisions[item.id] === "recusado",
  );
  const approvedSubtotal = approvedItems.reduce(
    (sum, item) => sum + itemTotal(item),
    0,
  );
  const approvedTotal = Math.max(
    0,
    approvedSubtotal -
      (approvedItems.length === order.itens.length ? order.desconto_centavos : 0),
  );
  const activeItem = order.itens[current];
  const vehicle = useMemo(() => vehicleName(order), [order]);

  function decide(decision: Decision) {
    if (!activeItem) return;
    setDecisions((value) => ({ ...value, [activeItem.id]: decision }));
    const nextUndecided = order.itens.findIndex(
      (item, index) => index > current && !decisions[item.id],
    );
    if (nextUndecided >= 0) {
      setCurrent(nextUndecided);
    } else if (decided + (decisions[activeItem.id] ? 0 : 1) === order.itens.length) {
      setReviewing(true);
    }
  }

  async function submit() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/orcamento/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decisoes: order.itens.map((item) => ({
            itemId: item.id,
            decisao: decisions[item.id],
          })),
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.erro || "Nao foi possivel enviar.");
      setOrder(payload as PublicServiceOrder);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Nao foi possivel enviar.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative mx-auto min-h-dvh w-full max-w-xl bg-background pb-32 sm:my-8 sm:min-h-0 sm:overflow-hidden sm:rounded-md sm:border sm:border-border sm:shadow-2xl">
      <header className="border-b border-border-subtle bg-card px-4 pb-4 pt-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-md bg-brand text-brand-foreground">
              <CarFront className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-bold leading-none">NOVOMEC</p>
              <p className="mt-1 text-[11px] text-muted-foreground">Orcamento digital</p>
            </div>
          </div>
          <Badge
            variant={
              order.status === "aprovada" || order.status === "aprovada_parcialmente"
                ? "success"
                : "neutral"
            }
          >
            {finished ? "Respondido" : `${progress}% analisado`}
          </Badge>
        </div>
      </header>

      <section className="overflow-hidden border-b border-border-subtle bg-surface-elevated px-4 pt-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase text-workflow-service">{order.numero}</p>
            <h1 className="mt-1 truncate text-xl font-bold">{vehicle}</h1>
            <p className="mt-1 font-mono text-xs text-muted-foreground">
              {order.placa} · {order.veiculo.motor || "Motor nao informado"}
            </p>
          </div>
          <p className="shrink-0 text-right text-xs text-muted-foreground">
            Cliente
            <strong className="mt-1 block max-w-28 truncate text-foreground">
              {order.cliente_nome}
            </strong>
          </p>
        </div>
        <ModernCarIllustration
          className="-mb-2 mt-1 max-h-52"
          approved={approvedItems.length}
          refused={refusedItems.length}
        />
      </section>

      {order.relato_cliente || order.odometro ? (
        <section className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1 border-b border-border-subtle bg-card px-4 py-3 text-xs">
          {order.odometro ? (
            <>
              <span className="text-muted-foreground">Quilometragem</span>
              <strong className="text-right">{order.odometro.toLocaleString("pt-BR")} km</strong>
            </>
          ) : null}
          {order.relato_cliente ? (
            <>
              <span className="text-muted-foreground">Solicitacao</span>
              <strong className="text-right leading-5">{order.relato_cliente}</strong>
            </>
          ) : null}
        </section>
      ) : null}

      {finished ? (
        <section className="px-4 py-6">
          <div className="text-center">
            <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-success-soft text-success">
              <CheckCircle2 className="size-7" />
            </span>
            <h2 className="mt-3 text-xl font-bold">{finalLabel(order.status)}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              A oficina recebeu sua decisao
              {order.decisao_cliente_em
                ? ` em ${new Date(order.decisao_cliente_em).toLocaleString("pt-BR")}.`
                : "."}
            </p>
          </div>
          <div className="mt-6 divide-y divide-border-subtle border-y border-border-subtle">
            {order.itens.map((item) => (
              <div key={item.id} className="flex items-center gap-3 py-3">
                {item.decisao_cliente === "aprovado" ? (
                  <CheckCircle2 className="size-5 shrink-0 text-success" />
                ) : (
                  <CircleX className="size-5 shrink-0 text-workflow-checklist" />
                )}
                <p className="min-w-0 flex-1 text-sm font-semibold">{item.descricao}</p>
                <strong className="shrink-0 text-sm">{money(itemTotal(item))}</strong>
              </div>
            ))}
          </div>
          <div className="mt-5 flex items-end justify-between border-t border-border pt-4">
            <span className="text-sm text-muted-foreground">Total autorizado</span>
            <strong className="text-2xl text-workflow-service">
              {money(order.total_aprovado_centavos)}
            </strong>
          </div>
        </section>
      ) : reviewing ? (
        <section className="px-4 py-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase text-workflow-service">Revisao final</p>
              <h2 className="mt-1 text-xl font-bold">Confira suas escolhas</h2>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setReviewing(false)}>
              <RotateCcw className="size-4" /> Revisar
            </Button>
          </div>
          <div className="mt-4 divide-y divide-border-subtle border-y border-border-subtle">
            {order.itens.map((item, index) => (
              <button
                type="button"
                key={item.id}
                onClick={() => {
                  setCurrent(index);
                  setReviewing(false);
                }}
                className="flex min-h-16 w-full items-center gap-3 py-3 text-left"
              >
                {decisions[item.id] === "aprovado" ? (
                  <CheckCircle2 className="size-5 shrink-0 text-success" />
                ) : (
                  <CircleX className="size-5 shrink-0 text-workflow-checklist" />
                )}
                <span className="min-w-0 flex-1">
                  <strong className="block text-sm">{item.descricao}</strong>
                  <span className="text-xs text-muted-foreground">
                    {decisions[item.id] === "aprovado" ? "Aprovado" : "Recusado"}
                  </span>
                </span>
                <strong className="text-sm">{money(itemTotal(item))}</strong>
              </button>
            ))}
          </div>
          <div className="mt-5 space-y-2">
            <div className="flex justify-between text-sm text-muted-foreground">
              <span>{approvedItems.length} aprovados</span>
              <strong className="text-foreground">{money(approvedSubtotal)}</strong>
            </div>
            <div className="flex justify-between text-sm text-muted-foreground">
              <span>{refusedItems.length} recusados</span>
              <strong className="text-foreground">{money(refusedItems.reduce((sum, item) => sum + itemTotal(item), 0))}</strong>
            </div>
            <div className="flex justify-between border-t border-border pt-3 text-lg">
              <span className="font-semibold">Total autorizado</span>
              <strong className="text-workflow-service">{money(approvedTotal)}</strong>
            </div>
          </div>
          {error ? <p className="mt-4 text-sm font-semibold text-workflow-checklist">{error}</p> : null}
        </section>
      ) : activeItem ? (
        <section className="px-4 py-5">
          <div className="mb-4">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>Item {current + 1} de {order.itens.length}</span>
              <span className="text-muted-foreground">{progress}%</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-selected">
              <div
                className="h-full rounded-full bg-workflow-service transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
          <div className="min-h-48 border-y border-border-subtle py-6">
            <Badge variant="neutral">{activeItem.tipo === "peca" ? "Peca" : "Servico"}</Badge>
            <h2 className="mt-3 text-2xl font-bold leading-tight">{activeItem.descricao}</h2>
            <p className="mt-4 text-sm text-muted-foreground">
              {activeItem.quantidade.toLocaleString("pt-BR")} × {money(activeItem.valor_centavos)}
            </p>
            <strong className="mt-1 block text-2xl text-workflow-service">
              {money(itemTotal(activeItem))}
            </strong>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <Button
              variant="ghost"
              size="sm"
              disabled={current === 0}
              onClick={() => setCurrent((value) => Math.max(0, value - 1))}
            >
              <ArrowLeft className="size-4" /> Anterior
            </Button>
            <div className="flex gap-1.5" aria-label="Progresso dos itens">
              {order.itens.map((item, index) => (
                <button
                  type="button"
                  key={item.id}
                  title={`Item ${index + 1}`}
                  onClick={() => setCurrent(index)}
                  className={cn(
                    "size-2.5 rounded-full bg-surface-selected",
                    decisions[item.id] === "aprovado" && "bg-success",
                    decisions[item.id] === "recusado" && "bg-workflow-checklist",
                    index === current && "ring-2 ring-foreground ring-offset-2 ring-offset-background",
                  )}
                />
              ))}
            </div>
            <Button
              variant="ghost"
              size="sm"
              disabled={current === order.itens.length - 1}
              onClick={() => setCurrent((value) => Math.min(order.itens.length - 1, value + 1))}
            >
              Proximo <ArrowRight className="size-4" />
            </Button>
          </div>
        </section>
      ) : null}

      {!finished ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-sidebar/95 p-3 backdrop-blur sm:absolute">
          <div className="mx-auto flex max-w-xl gap-2">
            {reviewing ? (
              <Button
                className="h-13 w-full bg-workflow-service text-white hover:bg-workflow-service/90"
                disabled={loading || decided !== order.itens.length}
                onClick={submit}
              >
                {loading ? <Loader2 className="size-5 animate-spin" /> : <FileCheck2 className="size-5" />}
                Enviar decisao
              </Button>
            ) : (
              <>
                <Button
                  variant="secondary"
                  className="h-13 flex-1 border border-workflow-checklist/50"
                  onClick={() => decide("recusado")}
                >
                  <CircleX className="size-5 text-workflow-checklist" /> Recusar
                </Button>
                <Button
                  className="h-13 flex-1 bg-success text-white hover:bg-success/90"
                  onClick={() => decide("aprovado")}
                >
                  <Check className="size-5" /> Aprovar
                </Button>
              </>
            )}
          </div>
          <p className="mx-auto mt-2 max-w-xl text-center text-[11px] text-muted-foreground">
            <ShieldCheck className="mr-1 inline size-3" />
            Sua resposta e enviada diretamente para a oficina.
          </p>
        </div>
      ) : null}
    </main>
  );
}
