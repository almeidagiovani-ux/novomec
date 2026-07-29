"use client";

import { Eye, EyeOff, Loader2, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ResetPasswordForm() {
  const params = useSearchParams();
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(form: FormData) {
    const password = String(form.get("password") ?? "");
    if (password !== String(form.get("confirmation") ?? "")) {
      setError("As senhas não são iguais.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: params.get("token"), password }),
      });
      const result = (await response.json()) as { erro?: string };
      if (!response.ok) throw new Error(result.erro ?? "Não foi possível redefinir a senha.");
      setComplete(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível continuar.");
    } finally {
      setLoading(false);
    }
  }

  if (complete) {
    return (
      <div className="mt-6 border-y border-border-subtle py-6">
        <LockKeyhole className="size-6 text-success" />
        <p className="mt-3 font-semibold">Senha atualizada.</p>
        <p className="mt-1 text-sm text-muted-foreground">Suas sessões anteriores foram encerradas.</p>
        <Button asChild className="mt-5 w-full">
          <Link href="/login">Entrar no Novomec</Link>
        </Button>
      </div>
    );
  }

  return (
    <form action={(form) => void submit(form)} className="mt-6 space-y-4">
      {["password", "confirmation"].map((name, index) => (
        <label key={name} className="block text-xs font-semibold uppercase text-muted-foreground">
          {index === 0 ? "Nova senha" : "Confirme a nova senha"}
          <div className="relative mt-1">
            <Input
              name={name}
              className="pr-11"
              type={visible ? "text" : "password"}
              minLength={12}
              maxLength={200}
              autoComplete="new-password"
              required
              autoFocus={index === 0}
            />
            {index === 0 ? (
              <button
                type="button"
                className="absolute right-3 top-3 text-muted-foreground"
                title={visible ? "Ocultar senha" : "Mostrar senha"}
                onClick={() => setVisible((value) => !value)}
              >
                {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            ) : null}
          </div>
        </label>
      ))}
      <p className="text-xs leading-5 text-muted-foreground">Use pelo menos 12 caracteres.</p>
      {error ? <p className="text-sm font-semibold text-critical-hover">{error}</p> : null}
      <Button className="h-12 w-full" type="submit" disabled={loading}>
        {loading ? <Loader2 className="size-4 animate-spin" /> : <LockKeyhole className="size-4" />}
        Salvar nova senha
      </Button>
    </form>
  );
}
