import { Check, ClipboardCheck, FileText, Search } from "lucide-react";

import { cn } from "@/lib/utils";

type WorkflowStage = "consulta" | "checklist" | "ordem";

const STAGES = [
  { key: "consulta", label: "Consulta", mobileLabel: "Consulta", icon: Search, color: "bg-workflow-query text-primary-foreground" },
  { key: "checklist", label: "Checklist", mobileLabel: "Checklist", icon: ClipboardCheck, color: "bg-workflow-checklist text-white" },
  { key: "ordem", label: "Ordem de serviço", mobileLabel: "OS", icon: FileText, color: "bg-workflow-service text-white" },
] as const;

export function WorkflowStepper({
  current,
  completed = [],
}: {
  current: WorkflowStage;
  completed?: WorkflowStage[];
}) {
  return (
    <ol className="grid grid-cols-3 overflow-hidden rounded-md border border-border-subtle bg-card" aria-label="Etapas do atendimento">
      {STAGES.map((stage, index) => {
        const Icon = stage.icon;
        const active = stage.key === current;
        const done = completed.includes(stage.key);
        return (
          <li key={stage.key} className={cn("relative flex min-w-0 items-center gap-2 border-r border-border-subtle px-2 py-3 last:border-r-0 sm:px-4", active && stage.color)}>
            <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold", active ? "border-current/50 bg-black/10" : done ? stage.color : "border-border bg-muted text-muted-foreground")}>
              {done ? <Check className="size-4" aria-hidden="true" /> : <Icon className="size-4" aria-hidden="true" />}
            </span>
            <span className="min-w-0">
              <span className={cn("block text-[10px] font-semibold uppercase sm:text-xs", active ? "text-current/75" : "text-muted-foreground")}>Etapa {index + 1}</span>
              <span className={cn("block truncate text-xs font-bold sm:hidden", active ? "text-current" : done ? "text-foreground" : "text-muted-foreground")}>{stage.mobileLabel}</span>
              <span className={cn("hidden truncate text-sm font-bold sm:block", active ? "text-current" : done ? "text-foreground" : "text-muted-foreground")}>{stage.label}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
