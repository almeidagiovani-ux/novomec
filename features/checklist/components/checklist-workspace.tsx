"use client";

import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ClipboardCheck,
  Gauge,
  Loader2,
  Minus,
  RotateCcw,
  Save,
  FileText,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { WorkflowStepper } from "@/components/workflow/workflow-stepper";
import type { ChecklistItem, ChecklistItemStatus, VehicleChecklist } from "../types";
import { InteractiveVehicleMap } from "./interactive-vehicle-map";

const STATUS_OPTIONS: Array<{
  value: Exclude<ChecklistItemStatus, "pendente">;
  label: string;
  icon: typeof Check;
}> = [
  { value: "ok", label: "OK", icon: Check },
  { value: "atencao", label: "Atenção", icon: AlertTriangle },
  { value: "nao_aplicavel", label: "N/A", icon: Minus },
];

function formatVehicle(checklist: VehicleChecklist) {
  const brand = checklist.veiculo.marca?.trim() ?? "";
  const model = checklist.veiculo.modelo?.trim().replace(new RegExp(`^${brand}/?`, "i"), "") ?? "";
  return [brand, model].filter(Boolean).join(" ");
}

function ItemRow({
  item,
  disabled,
  onUpdate,
}: {
  item: ChecklistItem;
  disabled: boolean;
  onUpdate: (item: ChecklistItem, patch: { status?: ChecklistItemStatus; observacao?: string | null }) => void;
}) {
  const [note, setNote] = useState(item.observacao ?? "");

  return (
    <div className={cn("border-b border-border-subtle px-4 py-4 last:border-b-0", item.status === "atencao" && "bg-critical-soft/45")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold leading-5 text-foreground">{item.titulo}</h3>
            {item.origem === "consulta" ? <Badge variant="technical">Da consulta</Badge> : null}
          </div>
          {item.referencia ? (
            <p className="mt-1 font-mono text-sm font-semibold text-primary">{item.referencia}</p>
          ) : null}
          {item.orientacao ? (
            <p className="mt-1 text-sm leading-5 text-muted-foreground">{item.orientacao}</p>
          ) : null}
        </div>
        {item.status !== "pendente" ? (
          <button
            type="button"
            title="Voltar para pendente"
            aria-label={`Voltar ${item.titulo} para pendente`}
            disabled={disabled}
            className="flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
            onClick={() => onUpdate(item, { status: "pendente" })}
          >
            <RotateCcw className="size-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label={`Resultado de ${item.titulo}`}>
        {STATUS_OPTIONS.map((option) => {
          const Icon = option.icon;
          const selected = item.status === option.value;
          return (
            <button
              key={option.value}
              type="button"
              disabled={disabled}
              aria-pressed={selected}
              onClick={() => onUpdate(item, { status: option.value })}
              className={cn(
                "flex h-11 items-center justify-center gap-1.5 rounded-md border px-2 text-sm font-semibold transition-colors disabled:opacity-50",
                selected && option.value === "ok" && "border-success bg-success-soft text-foreground",
                selected && option.value === "atencao" && "border-critical bg-critical-soft text-foreground",
                selected && option.value === "nao_aplicavel" && "border-technical bg-technical-soft text-foreground",
                !selected && "border-border bg-surface-elevated text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
              {option.label}
            </button>
          );
        })}
      </div>

      {item.status === "atencao" || item.observacao ? (
        <div className="mt-3">
          <label className="text-xs font-semibold uppercase text-muted-foreground" htmlFor={`note-${item.id}`}>
            Observação
          </label>
          <div className="mt-1 flex gap-2">
            <Input
              id={`note-${item.id}`}
              value={note}
              maxLength={500}
              disabled={disabled}
              placeholder="Descreva o que precisa de atenção"
              onChange={(event) => setNote(event.target.value)}
              onBlur={() => {
                const value = note.trim() || null;
                if (value !== item.observacao) onUpdate(item, { observacao: value });
              }}
            />
            <Button
              type="button"
              size="icon"
              variant="secondary"
              title="Salvar observação"
              disabled={disabled}
              onClick={() => onUpdate(item, { observacao: note.trim() || null })}
            >
              <Save className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function ChecklistWorkspace({ id }: { id: string }) {
  const [checklist, setChecklist] = useState<VehicleChecklist | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [generatingOrder, setGeneratingOrder] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch(`/api/checklists/${id}`);
    if (!response.ok) throw new Error("Checklist nao encontrado.");
    setChecklist((await response.json()) as VehicleChecklist);
  }, [id]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void load().catch((error) => toast.error(error.message)).finally(() => setLoading(false));
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  const sections = useMemo(() => {
    const grouped = new Map<string, ChecklistItem[]>();
    for (const item of checklist?.itens ?? []) {
      grouped.set(item.secao, [...(grouped.get(item.secao) ?? []), item]);
    }
    return Array.from(grouped.entries());
  }, [checklist]);

  const completed = checklist?.itens.filter((item) => item.status !== "pendente").length ?? 0;
  const total = checklist?.itens.length ?? 0;
  const attention = checklist?.itens.filter((item) => item.status === "atencao").length ?? 0;
  const progress = total ? Math.round((completed / total) * 100) : 0;
  const locked = checklist?.status === "concluido";

  async function patch(body: object, savingKey: string) {
    setSaving(savingKey);
    try {
      const response = await fetch(`/api/checklists/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.erro || "Nao foi possivel salvar.");
      setChecklist(payload as VehicleChecklist);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Nao foi possivel salvar.");
      await load();
    } finally {
      setSaving(null);
    }
  }

  function updateItem(
    item: ChecklistItem,
    itemPatch: { status?: ChecklistItemStatus; observacao?: string | null },
  ) {
    if (!checklist) return;
    setChecklist({
      ...checklist,
      itens: checklist.itens.map((current) =>
        current.id === item.id ? { ...current, ...itemPatch } : current,
      ),
    });
    void patch({ item: { id: item.id, ...itemPatch } }, item.id);
  }

  async function generateOrder() {
    setGeneratingOrder(true);
    try {
      const response = await fetch("/api/ordens-servico", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checklist_id: id }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.erro || "Nao foi possivel gerar a OS.");
      window.location.assign(`/ordem-servico/${payload.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Nao foi possivel gerar a OS.");
      setGeneratingOrder(false);
    }
  }

  if (loading) {
    return <div className="flex min-h-64 items-center justify-center gap-2 text-muted-foreground"><Loader2 className="size-5 animate-spin" /> Carregando checklist...</div>;
  }
  if (!checklist) return null;

  return (
    <div className="mx-auto w-full max-w-4xl pb-28">
      <WorkflowStepper current="checklist" completed={["consulta"]} />
      <div className="mb-4 flex items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/checklists"><ChevronLeft className="size-4" /> Checklists</Link>
        </Button>
        <Badge variant={locked ? "success" : "recommended"}>
          {locked ? "Concluído" : "Em andamento"}
        </Badge>
      </div>

      <section className="mt-4 border-y border-workflow-checklist/40 bg-card px-4 py-5 sm:rounded-md sm:border">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase text-workflow-checklist">Etapa 2 · Checklist</p>
            <h1 className="mt-1 text-xl font-bold text-foreground">{formatVehicle(checklist)}</h1>
            <p className="mt-1 font-mono text-sm font-semibold text-muted-foreground">
              {checklist.placa} · {checklist.veiculo.motor || "Motor não informado"} · {checklist.veiculo.ano_modelo || "Ano não informado"}
            </p>
          </div>
          <ClipboardCheck className="size-7 shrink-0 text-workflow-checklist" aria-hidden="true" />
        </div>
        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-semibold">{completed} de {total} verificados</span>
            <span className="font-bold text-workflow-checklist">{progress}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-workflow-checklist transition-[width]" style={{ width: `${progress}%` }} />
          </div>
          {attention > 0 ? <p className="mt-2 text-sm font-semibold text-critical-hover">{attention} {attention === 1 ? "item requer" : "itens requerem"} atenção</p> : null}
        </div>
      </section>

      <div className="mt-4">
        <InteractiveVehicleMap items={checklist.itens} />
      </div>

      <section className="mt-4 grid gap-3 border-y border-border-subtle bg-card px-4 py-4 sm:grid-cols-2 sm:rounded-md sm:border">
        <label className="text-xs font-semibold uppercase text-muted-foreground">
          Quilometragem
          <div className="relative mt-1">
            <Gauge className="absolute left-3 top-3 size-4 text-muted-foreground" aria-hidden="true" />
            <Input
              type="number"
              inputMode="numeric"
              className="pl-9"
              defaultValue={checklist.odometro ?? ""}
              disabled={locked}
              placeholder="Ex.: 128500"
              onBlur={(event) => {
                const value = event.target.value ? Number(event.target.value) : null;
                if (value !== checklist.odometro) void patch({ odometro: value }, "odometro");
              }}
            />
          </div>
        </label>
        <label className="text-xs font-semibold uppercase text-muted-foreground">
          Observação de entrada
          <Input
            className="mt-1"
            defaultValue={checklist.observacoes ?? ""}
            disabled={locked}
            placeholder="Queixa principal ou pedido do cliente"
            onBlur={(event) => {
              const value = event.target.value.trim() || null;
              if (value !== checklist.observacoes) void patch({ observacoes: value }, "observacoes");
            }}
          />
        </label>
      </section>

      <nav className="mt-4 flex gap-2 overflow-x-auto pb-2" aria-label="Seções do checklist">
        {sections.map(([section]) => (
          <a key={section} href={`#${section.replace(/\W+/g, "-").toLowerCase()}`} className="shrink-0 rounded-md border border-border bg-surface-elevated px-3 py-2 text-sm font-semibold text-muted-foreground">
            {section}
          </a>
        ))}
      </nav>

      <div className="mt-2 space-y-4">
        {sections.map(([section, items]) => (
          <section key={section} id={section.replace(/\W+/g, "-").toLowerCase()} className="scroll-mt-4 overflow-hidden border-y border-border-subtle bg-card sm:rounded-md sm:border">
            <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
              <h2 className="font-semibold text-foreground">{section}</h2>
              <span className="text-xs font-semibold text-muted-foreground">
                {items.filter((item) => item.status !== "pendente").length}/{items.length}
              </span>
            </div>
            {items.map((item) => (
              <ItemRow key={item.id} item={item} disabled={locked || saving === item.id} onUpdate={updateItem} />
            ))}
          </section>
        ))}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-sidebar/95 p-3 backdrop-blur">
        <div className="mx-auto flex max-w-4xl gap-2">
          {locked ? (
            <>
              <Button variant="secondary" size="icon" title="Reabrir checklist" onClick={() => void patch({ action: "reabrir" }, "action")} disabled={saving === "action" || generatingOrder}>
                <RotateCcw className="size-4" />
              </Button>
              <Button className="w-full bg-workflow-service text-white hover:bg-workflow-service/90" onClick={generateOrder} disabled={generatingOrder}>
                {generatingOrder ? <Loader2 className="size-4 animate-spin" /> : <FileText className="size-4" />}
                Transformar em ordem de serviço
              </Button>
            </>
          ) : (
            <Button className="w-full" onClick={() => void patch({ action: "concluir" }, "action")} disabled={saving === "action" || progress < 100}>
              {saving === "action" ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
              {progress < 100 ? `Faltam ${total - completed} itens` : "Concluir checklist"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
