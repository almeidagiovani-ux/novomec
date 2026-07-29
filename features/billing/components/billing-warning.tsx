import { AlertTriangle } from "lucide-react";
import Link from "next/link";

export function BillingWarning({ type }: { type: "PAST_DUE" | "CANCELING" }) {
  return (
    <div className="border-b border-workflow-checklist/50 bg-workflow-checklist-soft px-4 py-2 text-sm">
      <div className="mx-auto flex max-w-6xl items-center gap-2">
        <AlertTriangle className="size-4 shrink-0 text-workflow-checklist" />
        <p className="min-w-0 flex-1">
          {type === "PAST_DUE"
            ? "Não conseguimos renovar sua assinatura."
            : "Sua assinatura será encerrada ao fim do período pago."}
        </p>
        <Link href="/cobranca" className="shrink-0 font-semibold text-workflow-checklist">
          Ver cobrança
        </Link>
      </div>
    </div>
  );
}
