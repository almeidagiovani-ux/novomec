"use client";

import { ArrowRight, ClipboardCheck, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import type { VehicleChecklist } from "../types";

export function StartChecklistButton({ placa }: { placa: string }) {
  const [loading, setLoading] = useState(false);

  async function start() {
    setLoading(true);
    try {
      const response = await fetch("/api/checklists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ placa }),
      });
      const payload = (await response.json()) as VehicleChecklist & { erro?: string };
      if (!response.ok) throw new Error(payload.erro || "Nao foi possivel iniciar o checklist.");
      window.location.assign(`/checklist/${payload.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Nao foi possivel iniciar o checklist.");
      setLoading(false);
    }
  }

  return (
    <div className="sticky bottom-3 z-20 rounded-md border border-workflow-checklist/50 bg-sidebar/95 p-3 shadow-xl backdrop-blur">
      <div className="flex items-center gap-3">
        <span className="hidden size-10 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary sm:flex">
          <ClipboardCheck className="size-5 text-workflow-checklist" aria-hidden="true" />
        </span>
        <div className="hidden min-w-0 flex-1 sm:block">
          <p className="font-semibold text-foreground">Veiculo identificado</p>
          <p className="text-sm text-muted-foreground">Avance para a inspeção de entrada.</p>
        </div>
        <Button className="h-12 w-full bg-workflow-checklist text-white hover:bg-workflow-checklist/90 sm:w-auto" onClick={start} disabled={loading}>
          {loading ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <ClipboardCheck className="size-4" aria-hidden="true" />
          )}
          Transformar em checklist
          {!loading ? <ArrowRight className="size-4" aria-hidden="true" /> : null}
        </Button>
      </div>
    </div>
  );
}
