"use client";

import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Minus,
  Save,
} from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { ChecklistItem, ChecklistItemStatus } from "../types";
import { InteractiveVehicleMap } from "./interactive-vehicle-map";

const STATUS_OPTIONS = [
  { value: "ok", label: "OK", icon: Check },
  { value: "atencao", label: "Atenção", icon: AlertTriangle },
  { value: "nao_aplicavel", label: "N/A", icon: Minus },
] as const;

function CurrentItem({
  item,
  disabled,
  onUpdate,
  onAdvance,
}: {
  item: ChecklistItem;
  disabled: boolean;
  onUpdate: (item: ChecklistItem, patch: { status?: ChecklistItemStatus; observacao?: string | null }) => void;
  onAdvance: () => void;
}) {
  const [note, setNote] = useState(item.observacao ?? "");

  function choose(status: ChecklistItemStatus) {
    onUpdate(item, { status });
    if (status === "ok" || status === "nao_aplicavel") {
      window.setTimeout(onAdvance, 220);
    }
  }

  return (
    <div className={cn("border border-border-subtle bg-card p-4 sm:rounded-md", item.status === "atencao" && "border-critical/60 bg-critical-soft/40")}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="neutral">{item.secao}</Badge>
        {item.origem === "consulta" ? <Badge variant="technical">Da consulta</Badge> : null}
      </div>
      <h2 className="mt-3 text-xl font-bold">{item.titulo}</h2>
      {item.referencia ? <p className="mt-2 font-mono text-sm font-bold text-primary">{item.referencia}</p> : null}
      {item.orientacao ? <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.orientacao}</p> : null}

      <div className="mt-5 grid grid-cols-3 gap-2" role="group" aria-label={`Resultado de ${item.titulo}`}>
        {STATUS_OPTIONS.map((option) => {
          const Icon = option.icon;
          const selected = item.status === option.value;
          return (
            <button
              key={option.value}
              type="button"
              disabled={disabled}
              aria-pressed={selected}
              onClick={() => choose(option.value)}
              className={cn(
                "flex h-12 items-center justify-center gap-1.5 rounded-md border px-2 text-sm font-semibold transition-colors disabled:opacity-50",
                selected && option.value === "ok" && "border-success bg-success-soft",
                selected && option.value === "atencao" && "border-critical bg-critical-soft",
                selected && option.value === "nao_aplicavel" && "border-technical bg-technical-soft",
                !selected && "border-border bg-surface-elevated text-muted-foreground",
              )}
            >
              <Icon className="size-4" /> {option.label}
            </button>
          );
        })}
      </div>

      {item.status === "atencao" || note ? (
        <label className="mt-4 block text-xs font-semibold uppercase text-muted-foreground">
          O que requer atenção?
          <div className="mt-1 flex gap-2">
            <Input value={note} maxLength={500} disabled={disabled} placeholder="Descreva para levar à ordem de serviço" onChange={(event) => setNote(event.target.value)} />
            <Button type="button" size="icon" variant="secondary" title="Salvar observação" disabled={disabled} onClick={() => onUpdate(item, { observacao: note.trim() || null })}>
              <Save className="size-4" />
            </Button>
          </div>
        </label>
      ) : null}
    </div>
  );
}

export function ChecklistWizard({
  items,
  disabled,
  savingId,
  onUpdate,
}: {
  items: ChecklistItem[];
  disabled: boolean;
  savingId: string | null;
  onUpdate: (item: ChecklistItem, patch: { status?: ChecklistItemStatus; observacao?: string | null }) => void;
}) {
  const firstPending = Math.max(0, items.findIndex((item) => item.status === "pendente"));
  const [index, setIndex] = useState(firstPending);
  const current = items[index] ?? items[0];
  if (!current) return null;

  function next() {
    setIndex((value) => Math.min(items.length - 1, value + 1));
  }

  function selectSection(section: string) {
    const pending = items.findIndex((item) => item.secao === section && item.status === "pendente");
    const first = items.findIndex((item) => item.secao === section);
    setIndex(pending >= 0 ? pending : Math.max(0, first));
  }

  return (
    <section className="mt-4">
      <div className="sticky top-0 z-20 shadow-2xl">
        <InteractiveVehicleMap items={items} compact onSectionSelect={selectSection} />
      </div>
      <div className="mt-3 flex items-center justify-between px-4 text-xs font-semibold text-muted-foreground sm:px-0">
        <span>Item {index + 1} de {items.length}</span>
        <span>{current.secao}</span>
      </div>
      <div className="mt-2">
        <CurrentItem
          key={current.id}
          item={current}
          disabled={disabled || savingId === current.id}
          onUpdate={onUpdate}
          onAdvance={next}
        />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 px-4 sm:px-0">
        <Button variant="secondary" disabled={index === 0} onClick={() => setIndex((value) => Math.max(0, value - 1))}>
          <ArrowLeft className="size-4" /> Anterior
        </Button>
        <Button variant="secondary" disabled={index === items.length - 1} onClick={next}>
          Próximo <ArrowRight className="size-4" />
        </Button>
      </div>
    </section>
  );
}
