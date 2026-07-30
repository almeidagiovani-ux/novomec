"use client";

import {
  CheckCircle2,
  ChevronLeft,
  CircleDollarSign,
  FileText,
  Loader2,
  MessageCircle,
  Play,
  Plus,
  Trash2,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";
import { toast } from "sonner";

import { WorkflowStepper } from "@/components/workflow/workflow-stepper";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { ServiceOrder, ServiceOrderItem } from "../types";
import {
  currencyInputToCents,
  formatCurrencyInput,
  MAX_CURRENCY_CENTS,
} from "../currency";
import {
  customerEmailSchema,
  formatCpfCnpj,
  formatSaoPauloPhone,
  isValidBrazilianDocument,
  isValidSaoPauloPhone,
} from "@/features/customer/validation";
import type { TenantCustomer } from "@/features/customer/types";

const STATUS_LABELS = {
  rascunho: "Rascunho",
  aguardando_aprovacao: "Aguardando aprovação",
  aprovada: "Aprovada",
  aprovada_parcialmente: "Aprovada parcialmente",
  recusada: "Recusada pelo cliente",
  em_execucao: "Em execução",
  concluida: "Concluída",
} as const;

function money(cents: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

function parseMoney(value: string): number {
  const normalized = value.replace(/[^\d,.-]/g, "").replace(".", "").replace(",", ".");
  return Math.max(0, Math.round((Number(normalized) || 0) * 100));
}

function vehicleDisplayName(order: ServiceOrder): string {
  const brand = order.veiculo.marca?.trim() ?? "";
  const model = order.veiculo.modelo?.trim().replace(new RegExp(`^${brand}/?`, "i"), "") ?? "";
  return [brand, model].filter(Boolean).join(" ");
}

function OrderItemRow({
  item,
  locked,
  onPatch,
  onRemove,
}: {
  item: ServiceOrderItem;
  locked: boolean;
  onPatch: (item: ServiceOrderItem, patch: Partial<ServiceOrderItem>) => void;
  onRemove: (id: string) => void;
}) {
  const priceErrorId = useId();
  const [unitValue, setUnitValue] = useState(formatCurrencyInput(item.valor_centavos));
  const [priceError, setPriceError] = useState<string | null>(null);

  return (
    <div className="grid gap-3 border-b border-border-subtle px-4 py-4 last:border-b-0 sm:grid-cols-[110px_1fr_80px_130px_40px] sm:items-end">
      <label className="text-xs font-semibold uppercase text-muted-foreground">
        Tipo
        <select
          className="mt-1 h-11 w-full rounded-md border border-input bg-surface-elevated px-3 text-sm font-semibold text-foreground"
          value={item.tipo}
          disabled={locked}
          onChange={(event) => onPatch(item, { tipo: event.target.value as ServiceOrderItem["tipo"] })}
        >
          <option value="servico">Serviço</option>
          <option value="peca">Peça</option>
        </select>
      </label>
      <label className="text-xs font-semibold uppercase text-muted-foreground">
        Descrição
        <Input
          className="mt-1"
          defaultValue={item.descricao}
          disabled={locked}
          onBlur={(event) => {
            const descricao = event.target.value.trim();
            if (descricao && descricao !== item.descricao) onPatch(item, { descricao });
          }}
        />
        {item.decisao_cliente ? (
          <span
            className={cn(
              "mt-1 block text-[11px] normal-case",
              item.decisao_cliente === "aprovado"
                ? "text-success"
                : "text-workflow-checklist",
            )}
          >
            {item.decisao_cliente === "aprovado"
              ? "Aprovado pelo cliente"
              : "Recusado pelo cliente"}
          </span>
        ) : null}
      </label>
      <label className="text-xs font-semibold uppercase text-muted-foreground">
        Qtd.
        <Input
          className="mt-1"
          type="number"
          min="0.1"
          step="0.1"
          defaultValue={item.quantidade}
          disabled={locked}
          onBlur={(event) => {
            const quantidade = Number(event.target.value) || 1;
            if (quantidade !== item.quantidade) onPatch(item, { quantidade });
          }}
        />
      </label>
      <label className="text-xs font-semibold uppercase text-muted-foreground">
        Valor unitário
        <Input
          className="mt-1 font-mono"
          inputMode="numeric"
          value={unitValue}
          disabled={locked}
          aria-invalid={Boolean(priceError)}
          aria-describedby={priceError ? priceErrorId : undefined}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => {
            const cents = currencyInputToCents(event.target.value);
            if (cents === null) {
              setUnitValue("");
              setPriceError(null);
              return;
            }
            if (cents > MAX_CURRENCY_CENTS) {
              setPriceError("Valor máximo: R$ 1.000.000,00.");
              return;
            }
            setUnitValue(formatCurrencyInput(cents));
            setPriceError(null);
          }}
          onBlur={(event) => {
            const valor_centavos = currencyInputToCents(event.target.value);
            if (!valor_centavos) {
              setUnitValue(formatCurrencyInput(0));
              setPriceError("Informe um valor maior que R$ 0,00.");
              return;
            }
            setUnitValue(formatCurrencyInput(valor_centavos));
            setPriceError(null);
            if (valor_centavos !== item.valor_centavos) onPatch(item, { valor_centavos });
          }}
        />
        {priceError ? (
          <span id={priceErrorId} className="mt-1 block text-[11px] normal-case text-critical-hover">
            {priceError}
          </span>
        ) : null}
      </label>
      <Button type="button" variant="ghost" size="icon" title="Remover item" disabled={locked} onClick={() => onRemove(item.id)}>
        <Trash2 className="size-4 text-critical-hover" />
      </Button>
    </div>
  );
}

export function ServiceOrderWorkspace({ id }: { id: number }) {
  const [order, setOrder] = useState<ServiceOrder | null>(null);
  const [customers, setCustomers] = useState<TenantCustomer[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [newDescription, setNewDescription] = useState("");
  const [newType, setNewType] = useState<ServiceOrderItem["tipo"]>("servico");

  const load = useCallback(async () => {
    const response = await fetch(`/api/ordens-servico/${id}`);
    if (!response.ok) throw new Error("Ordem de serviço não encontrada.");
    setOrder((await response.json()) as ServiceOrder);
  }, [id]);

  const loadCustomers = useCallback(async () => {
    const response = await fetch("/api/clientes");
    if (!response.ok) return;
    setCustomers((await response.json()) as TenantCustomer[]);
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void Promise.all([load(), loadCustomers()])
        .catch((error) => toast.error(error.message))
        .finally(() => setLoading(false));
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [load, loadCustomers]);

  useEffect(() => {
    if (order?.status !== "aguardando_aprovacao") return;
    const interval = window.setInterval(() => void load(), 4000);
    return () => window.clearInterval(interval);
  }, [load, order?.status]);

  async function patch(body: object) {
    setSaving(true);
    try {
      const response = await fetch(`/api/ordens-servico/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.erro || "Não foi possível salvar.");
      setOrder(payload as ServiceOrder);
      if (payload.cliente_id) void loadCustomers();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.");
      await load();
    } finally {
      setSaving(false);
    }
  }

  function updateFields(fields: object) {
    void patch({ fields });
  }

  async function sendEstimate() {
    setSending(true);
    try {
      const response = await fetch(`/api/ordens-servico/${id}/enviar-whatsapp`, {
        method: "POST",
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.erro || "Não foi possível enviar.");
      await load();
      toast.success("Orçamento enviado pelo WhatsApp.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar.");
    } finally {
      setSending(false);
    }
  }

  if (loading) return <div className="flex min-h-64 items-center justify-center gap-2 text-muted-foreground"><Loader2 className="size-5 animate-spin" /> Carregando OS...</div>;
  if (!order) return null;
  const locked = order.status !== "rascunho";
  const customerReady = Boolean(
    order.cliente_nome &&
      order.cliente_email &&
      order.cliente_telefone &&
      order.cliente_documento &&
      isValidSaoPauloPhone(order.cliente_telefone) &&
      isValidBrazilianDocument(order.cliente_documento) &&
      customerEmailSchema.safeParse(order.cliente_email).success,
  );
  const pricesReady =
    order.itens.length > 0 &&
    order.itens.every(
      (item) =>
        item.quantidade > 0 &&
        item.valor_centavos > 0 &&
        item.valor_centavos <= MAX_CURRENCY_CENTS,
    );
  const vehicleName = vehicleDisplayName(order);

  return (
    <div className="mx-auto w-full max-w-5xl pb-28">
      <WorkflowStepper current="ordem" completed={["consulta", "checklist"]} />
      <div className="mb-4 mt-4 flex items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm"><Link href="/ordens-servico"><ChevronLeft className="size-4" /> Ordens</Link></Button>
        <Badge
          variant={
            ["aprovada", "aprovada_parcialmente", "em_execucao", "concluida"].includes(
              order.status,
            )
              ? "success"
              : "neutral"
          }
        >
          {STATUS_LABELS[order.status]}
        </Badge>
      </div>

      <section className="border-y border-workflow-service/50 bg-card px-4 py-5 sm:rounded-md sm:border">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase text-workflow-service">Etapa 3 · Ordem de serviço</p>
            <h1 className="mt-1 text-2xl font-bold">{order.numero}</h1>
            <p className="mt-1 font-semibold">{vehicleName}</p>
            <p className="font-mono text-sm text-muted-foreground">{order.placa} · {order.veiculo.motor || "Motor não informado"}</p>
          </div>
          <FileText className="size-8 shrink-0 text-workflow-service" />
        </div>
      </section>

      <section className="mt-4 border-y border-border-subtle bg-card p-4 sm:rounded-md sm:border">
        <div className="flex items-center gap-2">
          <UserRound className="size-4 text-workflow-service" />
          <h2 className="font-semibold">Cliente e entrada</h2>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-xs font-semibold uppercase text-muted-foreground sm:col-span-2 lg:col-span-3">
            Cliente cadastrado
            <select
              className="mt-1 h-11 w-full rounded-md border border-input bg-surface-elevated px-3 text-sm font-semibold text-foreground"
              value={order.cliente_id ?? ""}
              disabled={locked}
              onChange={(event) => {
                const customer = customers.find(
                  (candidate) => candidate.id === event.target.value,
                );
                if (!customer) {
                  updateFields({
                    cliente_nome: null,
                    cliente_email: null,
                    cliente_telefone: null,
                    cliente_documento: null,
                  });
                  return;
                }
                updateFields({
                  cliente_nome: customer.nome,
                  cliente_email: customer.email,
                  cliente_telefone: customer.telefone,
                  cliente_documento: customer.documento,
                });
              }}
            >
              <option value="">Novo cliente</option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.nome} · {customer.telefone}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold uppercase text-muted-foreground">
            Nome *
            <Input
              key={`nome-${order.cliente_id ?? "novo"}-${order.cliente_nome ?? ""}`}
              className="mt-1"
              defaultValue={order.cliente_nome ?? ""}
              disabled={locked}
              placeholder="Nome completo"
              onBlur={(event) => {
                const value = event.target.value.trim();
                if (value.length < 3) return toast.error("Informe o nome completo do cliente.");
                updateFields({ cliente_nome: value });
              }}
            />
          </label>
          <label className="text-xs font-semibold uppercase text-muted-foreground">
            E-mail *
            <Input
              key={`email-${order.cliente_id ?? "novo"}-${order.cliente_email ?? ""}`}
              className="mt-1"
              type="email"
              defaultValue={order.cliente_email ?? ""}
              disabled={locked}
              inputMode="email"
              placeholder="cliente@email.com"
              onBlur={(event) => {
                const value = event.target.value.trim().toLowerCase();
                event.target.value = value;
                if (!customerEmailSchema.safeParse(value).success) {
                  return toast.error("Informe um e-mail válido.");
                }
                updateFields({ cliente_email: value });
              }}
            />
          </label>
          <label className="text-xs font-semibold uppercase text-muted-foreground">
            WhatsApp de SP *
            <Input
              key={`telefone-${order.cliente_id ?? "novo"}-${order.cliente_telefone ?? ""}`}
              className="mt-1"
              defaultValue={order.cliente_telefone ?? ""}
              disabled={locked}
              inputMode="tel"
              placeholder="(19) 99999-0000"
              onChange={(event) => {
                event.target.value = formatSaoPauloPhone(event.target.value);
              }}
              onBlur={(event) => {
                if (!isValidSaoPauloPhone(event.target.value)) {
                  return toast.error("Informe um telefone válido com DDD de São Paulo.");
                }
                updateFields({ cliente_telefone: event.target.value });
              }}
            />
          </label>
          <label className="text-xs font-semibold uppercase text-muted-foreground">
            CPF/CNPJ *
            <Input
              key={`documento-${order.cliente_id ?? "novo"}-${order.cliente_documento ?? ""}`}
              className="mt-1"
              defaultValue={order.cliente_documento ?? ""}
              disabled={locked}
              inputMode="numeric"
              placeholder="000.000.000-00"
              onChange={(event) => {
                event.target.value = formatCpfCnpj(event.target.value);
              }}
              onBlur={(event) => {
                if (!isValidBrazilianDocument(event.target.value)) {
                  return toast.error("CPF ou CNPJ inválido.");
                }
                updateFields({ cliente_documento: event.target.value });
              }}
            />
          </label>
          <label className="text-xs font-semibold uppercase text-muted-foreground">
            Quilometragem
            <Input className="mt-1" type="number" defaultValue={order.odometro ?? ""} disabled={locked} onBlur={(event) => updateFields({ odometro: event.target.value ? Number(event.target.value) : null })} />
          </label>
        </div>
        <label className="mt-3 block text-xs font-semibold uppercase text-muted-foreground">Relato do cliente<Input className="mt-1" defaultValue={order.relato_cliente ?? ""} disabled={locked} placeholder="Queixa ou serviço solicitado" onBlur={(event) => updateFields({ relato_cliente: event.target.value.trim() || null })} /></label>
      </section>

      <section className="mt-4 overflow-hidden border-y border-border-subtle bg-card sm:rounded-md sm:border">
        <div className="flex items-center justify-between px-4 py-3">
          <div>
            <h2 className="font-semibold">Serviços e peças</h2>
            <p className="text-xs text-muted-foreground">
              {pricesReady || locked
                ? "Itens de atenção do checklist já entram aqui."
                : "Preencha o valor unitário de todos os itens para enviar."}
            </p>
          </div>
          <Badge variant="neutral">{order.itens.length} itens</Badge>
        </div>
        {order.itens.length ? order.itens.map((item) => (
          <OrderItemRow
            key={item.id}
            item={item}
            locked={locked}
            onPatch={(current, itemPatch) => {
              setOrder({ ...order, itens: order.itens.map((value) => value.id === current.id ? { ...value, ...itemPatch } : value) });
              void patch({ item: { id: current.id, ...itemPatch } });
            }}
            onRemove={(itemId) => void patch({ remove_item: itemId })}
          />
        )) : <p className="border-t border-border-subtle px-4 py-6 text-sm text-muted-foreground">Nenhum item gerado. Adicione o serviço solicitado abaixo.</p>}

        {!locked ? (
          <div className="border-t border-border-subtle bg-surface-elevated p-4">
            <div className="grid gap-2 sm:grid-cols-[120px_1fr_auto]">
              <select className="h-11 rounded-md border border-input bg-card px-3 text-sm font-semibold" value={newType} onChange={(event) => setNewType(event.target.value as ServiceOrderItem["tipo"])}>
                <option value="servico">Serviço</option><option value="peca">Peça</option>
              </select>
              <Input value={newDescription} placeholder="Adicionar serviço ou peça" onChange={(event) => setNewDescription(event.target.value)} />
              <Button
                variant="secondary"
                disabled={newDescription.trim().length < 2 || saving}
                onClick={() => {
                  void patch({ add_item: { tipo: newType, descricao: newDescription.trim(), quantidade: 1, valor_centavos: 0 } });
                  setNewDescription("");
                }}
              ><Plus className="size-4" /> Adicionar</Button>
            </div>
          </div>
        ) : null}
      </section>

      <section className="mt-4 border-y border-workflow-service/40 bg-workflow-service-soft p-4 sm:rounded-md sm:border">
        <div className="ml-auto max-w-sm space-y-2">
          <div className="flex justify-between text-sm"><span className="text-muted-foreground">Subtotal</span><strong>{money(order.subtotal_centavos)}</strong></div>
          <label className="flex items-center justify-between gap-4 text-sm text-muted-foreground">
            Desconto
            <Input className="h-9 w-32 text-right" inputMode="decimal" defaultValue={(order.desconto_centavos / 100).toFixed(2).replace(".", ",")} disabled={locked} onBlur={(event) => updateFields({ desconto_centavos: parseMoney(event.target.value) })} />
          </label>
          <div className="flex justify-between border-t border-workflow-service/30 pt-3 text-lg"><span className="font-semibold">Total</span><strong className="text-workflow-service">{money(order.total_centavos)}</strong></div>
          {order.decisao_cliente_em ? (
            <div className="flex justify-between border-t border-workflow-service/30 pt-3 text-lg">
              <span className="font-semibold">Autorizado</span>
              <strong className="text-success">{money(order.total_aprovado_centavos)}</strong>
            </div>
          ) : null}
        </div>
      </section>

      <label className="mt-4 block border-y border-border-subtle bg-card p-4 text-xs font-semibold uppercase text-muted-foreground sm:rounded-md sm:border">
        Observações internas
        <Input className="mt-1" defaultValue={order.observacoes_internas ?? ""} disabled={locked} placeholder="Observações da oficina" onBlur={(event) => updateFields({ observacoes_internas: event.target.value.trim() || null })} />
      </label>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-sidebar/95 p-3 backdrop-blur">
        <div className="mx-auto flex max-w-5xl gap-2">
          {order.status === "rascunho" ? (
            <Button
              className="w-full bg-workflow-service text-white hover:bg-workflow-service/90"
              disabled={saving || sending || !customerReady || !pricesReady}
              onClick={sendEstimate}
            >
              {sending ? <Loader2 className="size-4 animate-spin" /> : <MessageCircle className="size-4" />}
              Enviar orçamento pelo WhatsApp
            </Button>
          ) : null}
          {order.status === "aguardando_aprovacao" ? (
            <Button className="w-full" variant="secondary" disabled={sending} onClick={sendEstimate}>
              {sending ? <Loader2 className="size-4 animate-spin" /> : <MessageCircle className="size-4" />}
              Aguardando cliente · Reenviar
            </Button>
          ) : null}
          {order.status === "aprovada" || order.status === "aprovada_parcialmente" ? <Button className="w-full bg-workflow-service text-white hover:bg-workflow-service/90" disabled={saving} onClick={() => void patch({ action: "iniciar" })}><Play className="size-4" /> Iniciar itens autorizados</Button> : null}
          {order.status === "recusada" ? <Button className="w-full" variant="secondary" disabled={saving} onClick={() => void patch({ action: "reabrir" })}><CircleDollarSign className="size-4" /> Revisar orçamento</Button> : null}
          {order.status === "em_execucao" ? <Button className="w-full bg-workflow-service text-white hover:bg-workflow-service/90" disabled={saving} onClick={() => void patch({ action: "concluir" })}><CheckCircle2 className="size-4" /> Concluir serviço</Button> : null}
          {order.status === "concluida" ? <Button className="w-full" variant="secondary" disabled={saving} onClick={() => void patch({ action: "reabrir" })}><CircleDollarSign className="size-4" /> Reabrir como rascunho</Button> : null}
        </div>
      </div>
    </div>
  );
}
