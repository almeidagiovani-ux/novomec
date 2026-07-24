"use client";

import {
  CheckCircle2,
  ChevronLeft,
  ClipboardCheck,
  FileText,
  Gauge,
  Loader2,
  RotateCcw,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { WorkflowStepper } from "@/components/workflow/workflow-stepper";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ChecklistItem, ChecklistItemStatus, VehicleChecklist } from "../types";
import { ChecklistWizard } from "./checklist-wizard";

function formatVehicle(checklist: VehicleChecklist) {
  const brand = checklist.veiculo.marca?.trim() ?? "";
  const model =
    checklist.veiculo.modelo?.trim().replace(new RegExp(`^${brand}/?`, "i"), "") ?? "";
  return [brand, model].filter(Boolean).join(" ");
}

export function ChecklistWorkspace({ id }: { id: string }) {
  const [checklist, setChecklist] = useState<VehicleChecklist | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [generatingOrder, setGeneratingOrder] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch(`/api/checklists/${id}`);
    if (!response.ok) throw new Error("Checklist não encontrado.");
    setChecklist((await response.json()) as VehicleChecklist);
  }, [id]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void load().catch((error) => toast.error(error.message)).finally(() => setLoading(false));
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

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
      if (!response.ok) throw new Error(payload.erro || "Não foi possível salvar.");
      setChecklist(payload as VehicleChecklist);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.");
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
      if (!response.ok) throw new Error(payload.erro || "Não foi possível gerar a OS.");
      window.location.assign(`/ordem-servico/${payload.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível gerar a OS.");
      setGeneratingOrder(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="size-5 animate-spin" /> Carregando checklist...
      </div>
    );
  }
  if (!checklist) return null;

  return (
    <div className="mx-auto w-full max-w-4xl pb-8">
      <WorkflowStepper current="checklist" completed={["consulta"]} />
      <div className="mb-4 flex items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/checklists">
            <ChevronLeft className="size-4" /> Checklists
          </Link>
        </Button>
        <Badge variant={locked ? "success" : "recommended"}>
          {locked ? "Concluído" : "Em andamento"}
        </Badge>
      </div>

      <section className="mt-4 border-y border-workflow-checklist/40 bg-card px-4 py-5 sm:rounded-md sm:border">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase text-workflow-checklist">
              Etapa 2 · Checklist
            </p>
            <h1 className="mt-1 text-xl font-bold">{formatVehicle(checklist)}</h1>
            <p className="mt-1 font-mono text-sm font-semibold text-muted-foreground">
              {checklist.placa} · {checklist.veiculo.motor || "Motor não informado"} ·{" "}
              {checklist.veiculo.ano_modelo || "Ano não informado"}
            </p>
          </div>
          <ClipboardCheck className="size-7 shrink-0 text-workflow-checklist" />
        </div>
        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-semibold">
              {completed} de {total} verificados
            </span>
            <span className="font-bold text-workflow-checklist">{progress}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-workflow-checklist transition-[width]"
              style={{ width: `${progress}%` }}
            />
          </div>
          {attention > 0 ? (
            <p className="mt-2 text-sm font-semibold text-critical-hover">
              {attention} {attention === 1 ? "item requer" : "itens requerem"} atenção
            </p>
          ) : null}
        </div>
      </section>

      <section className="mt-4 grid gap-3 border-y border-border-subtle bg-card px-4 py-4 sm:grid-cols-2 sm:rounded-md sm:border">
        <label className="text-xs font-semibold uppercase text-muted-foreground">
          Quilometragem
          <div className="relative mt-1">
            <Gauge className="absolute left-3 top-3 size-4 text-muted-foreground" />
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
              if (value !== checklist.observacoes) {
                void patch({ observacoes: value }, "observacoes");
              }
            }}
          />
        </label>
      </section>

      <div className="mt-4 overflow-hidden border-y border-border bg-sidebar p-3 sm:rounded-md sm:border">
        <div className="mx-auto flex min-w-0 max-w-4xl gap-2">
          {locked ? (
            <>
              <Button
                variant="secondary"
                size="icon"
                title="Reabrir checklist"
                onClick={() => void patch({ action: "reabrir" }, "action")}
                disabled={saving === "action" || generatingOrder}
              >
                <RotateCcw className="size-4" />
              </Button>
              <Button
                className="min-w-0 flex-1 bg-workflow-service px-2 text-xs text-white hover:bg-workflow-service/90 sm:text-sm"
                onClick={generateOrder}
                disabled={generatingOrder}
              >
                {generatingOrder ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <FileText className="size-4" />
                )}
                Transformar em ordem de serviço
              </Button>
            </>
          ) : (
            <Button
              className="w-full"
              onClick={() => void patch({ action: "concluir" }, "action")}
              disabled={saving === "action" || progress < 100}
            >
              {saving === "action" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              {progress < 100 ? `Faltam ${total - completed} itens` : "Concluir checklist"}
            </Button>
          )}
        </div>
      </div>

      <ChecklistWizard
        items={checklist.itens}
        disabled={locked}
        savingId={saving}
        onUpdate={updateItem}
      />
    </div>
  );
}
