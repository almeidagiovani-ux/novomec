"use client";

import { Eye, EyeOff, Loader2, LockKeyhole } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function PasswordSetupForm() {
  const params = useSearchParams();
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(form: FormData) {
    const password = String(form.get("password") ?? "");
    const confirmation = String(form.get("confirmation") ?? "");
    if (password !== confirmation) {
      setError("As senhas não são iguais.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/password/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: params.get("token"), password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.erro || "Não foi possível criar a senha.");
      router.replace("/cobranca");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível continuar.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form action={(form) => void submit(form)} className="mt-6 space-y-4">
      {["password", "confirmation"].map((name, index) => (
        <label key={name} className="block text-xs font-semibold uppercase text-muted-foreground">
          {index === 0 ? "Crie sua senha" : "Confirme a senha"}
          <div className="relative mt-1">
            <LockKeyhole className="absolute left-3 top-3.5 size-4 text-muted-foreground" />
            <Input
              name={name}
              className="px-9"
              type={visible ? "text" : "password"}
              minLength={12}
              maxLength={200}
              autoComplete={index === 0 ? "new-password" : "new-password"}
              required
              autoFocus={index === 0}
            />
            <button type="button" className="absolute right-3 top-3 text-muted-foreground" title={visible ? "Ocultar senha" : "Mostrar senha"} onClick={() => setVisible((value) => !value)}>
              {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </label>
      ))}
      <p className="text-xs leading-5 text-muted-foreground">
        Use pelo menos 12 caracteres. Frases longas são bem-vindas.
      </p>
      {error ? <p className="text-sm font-semibold text-critical-hover">{error}</p> : null}
      <Button className="h-12 w-full" type="submit" disabled={loading}>
        {loading ? <Loader2 className="size-4 animate-spin" /> : <LockKeyhole className="size-4" />}
        Criar senha e continuar
      </Button>
    </form>
  );
}
