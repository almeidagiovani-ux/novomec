"use client";

import { ArrowLeft, Loader2, Mail } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ForgotPasswordForm() {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(form: FormData) {
    setLoading(true);
    try {
      const response = await fetch("/api/password/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identity: form.get("identity") }),
      });
      const result = (await response.json()) as { mensagem?: string };
      setMessage(
        result.mensagem ??
          "Se a conta existir, enviaremos as instruções de recuperação.",
      );
    } finally {
      setLoading(false);
    }
  }

  if (message) {
    return (
      <div className="mt-6 border-y border-border-subtle py-6">
        <Mail className="size-6 text-primary" />
        <p className="mt-3 text-sm leading-6">{message}</p>
        <Link className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary" href="/login">
          <ArrowLeft className="size-4" />
          Voltar ao acesso
        </Link>
      </div>
    );
  }

  return (
    <form action={(form) => void submit(form)} className="mt-6 space-y-4">
      <label className="block text-xs font-semibold uppercase text-muted-foreground">
        E-mail ou usuário
        <Input
          name="identity"
          className="mt-1"
          autoComplete="username"
          autoCapitalize="none"
          required
          autoFocus
        />
      </label>
      <Button className="h-12 w-full" type="submit" disabled={loading}>
        {loading ? <Loader2 className="size-4 animate-spin" /> : <Mail className="size-4" />}
        Enviar instruções
      </Button>
      <Link className="flex items-center justify-center gap-2 text-sm font-semibold text-muted-foreground" href="/login">
        <ArrowLeft className="size-4" />
        Voltar
      </Link>
    </form>
  );
}
