"use client";

import { ArrowRight, Building2, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatSaoPauloPhone } from "@/features/customer/validation";

export function RegistrationForm({
  endpoint = "/api/registration",
  submitLabel = "Confirmar e-mail",
}: {
  endpoint?: string;
  submitLabel?: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(form: FormData) {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: form.get("companyName"),
          ownerName: form.get("ownerName"),
          email: form.get("email"),
          phone: form.get("phone") || undefined,
          termsAccepted: form.get("terms") === "on",
          privacyAccepted: form.get("privacy") === "on",
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.intentId) {
        throw new Error(result.erro || "Não foi possível iniciar o cadastro.");
      }
      router.push(
        `/ativar?intent=${encodeURIComponent(result.intentId)}&email=${encodeURIComponent(result.emailMasked)}`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível continuar.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form action={(form) => void submit(form)} className="mt-6 space-y-4">
      <label className="block text-xs font-semibold uppercase text-muted-foreground">
        Nome da oficina
        <div className="relative mt-1">
          <Building2 className="absolute left-3 top-3.5 size-4 text-muted-foreground" />
          <Input name="companyName" className="pl-9" required minLength={2} maxLength={120} autoFocus />
        </div>
      </label>
      <label className="block text-xs font-semibold uppercase text-muted-foreground">
        Seu nome
        <Input name="ownerName" className="mt-1" required minLength={3} maxLength={120} autoComplete="name" />
      </label>
      <label className="block text-xs font-semibold uppercase text-muted-foreground">
        E-mail
        <Input name="email" className="mt-1" type="email" required maxLength={254} autoComplete="email" />
      </label>
      <label className="block text-xs font-semibold uppercase text-muted-foreground">
        Telefone <span className="normal-case font-normal">(opcional)</span>
        <Input
          name="phone"
          className="mt-1"
          inputMode="numeric"
          autoComplete="tel"
          placeholder="(11) 99999-0000"
          onChange={(event) => {
            event.currentTarget.value = formatSaoPauloPhone(event.currentTarget.value);
          }}
        />
      </label>
      <label className="flex items-start gap-3 text-sm leading-5">
        <input name="terms" type="checkbox" required className="mt-0.5 size-5 accent-primary" />
        <span>Li e aceito os termos de uso do Novomec.</span>
      </label>
      <label className="flex items-start gap-3 text-sm leading-5">
        <input name="privacy" type="checkbox" required className="mt-0.5 size-5 accent-primary" />
        <span>Li e aceito a política de privacidade.</span>
      </label>
      {error ? <p className="text-sm font-semibold text-critical-hover">{error}</p> : null}
      <Button className="h-12 w-full" type="submit" disabled={loading}>
        {loading ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4" />}
        {submitLabel}
      </Button>
      <p className="text-center text-xs leading-5 text-muted-foreground">
        Plano Novomec Essencial: R$ 127,00 por mês. Nenhuma cobrança acontece nesta etapa.
      </p>
    </form>
  );
}
