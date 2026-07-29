"use client";

import { ArrowRight, Loader2, RotateCcw } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ActivationForm() {
  const router = useRouter();
  const params = useSearchParams();
  const intentId = params.get("intent") ?? "";
  const linkToken = params.get("token");
  const email = params.get("email") ?? "seu e-mail";
  const attemptedLink = useRef(false);
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState(60);

  const verify = useCallback(async (payload: { code?: string; linkToken?: string }) => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/activation/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intentId, ...payload }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.erro || "Não foi possível confirmar.");
      router.replace(
        result.nextUrl ??
          `/criar-senha?token=${encodeURIComponent(result.passwordToken)}`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível confirmar.");
    } finally {
      setLoading(false);
    }
  }, [intentId, router]);

  useEffect(() => {
    if (!linkToken || !intentId || attemptedLink.current) return;
    attemptedLink.current = true;
    void verify({ linkToken });
  }, [intentId, linkToken, verify]);

  useEffect(() => {
    const timer = window.setInterval(() => setRemaining((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, []);

  async function resend() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/activation/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intentId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.erro || "Não foi possível reenviar.");
      setRemaining(result.retryAfterSeconds ?? 60);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível reenviar.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-6">
      <p className="text-sm leading-6 text-muted-foreground">
        Enviamos um código para <strong className="text-foreground">{email}</strong>.
      </p>
      <label className="mt-5 block text-xs font-semibold uppercase text-muted-foreground">
        Código de seis dígitos
        <Input
          className="mt-2 h-14 text-center font-mono text-2xl font-bold tracking-[0.35em]"
          value={code}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          aria-describedby={error ? "activation-error" : undefined}
          onChange={(event) => setCode(event.currentTarget.value.replace(/\D/g, "").slice(0, 6))}
          onKeyDown={(event) => {
            if (event.key === "Enter" && code.length === 6) void verify({ code });
          }}
          autoFocus={!linkToken}
        />
      </label>
      {error ? <p id="activation-error" className="mt-3 text-sm font-semibold text-critical-hover">{error}</p> : null}
      <Button className="mt-5 h-12 w-full" disabled={loading || code.length !== 6} onClick={() => void verify({ code })}>
        {loading ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4" />}
        Confirmar código
      </Button>
      <Button className="mt-2 w-full" variant="ghost" disabled={loading || remaining > 0} onClick={() => void resend()}>
        <RotateCcw className="size-4" />
        {remaining > 0 ? `Reenviar em 00:${String(remaining).padStart(2, "0")}` : "Reenviar código"}
      </Button>
    </div>
  );
}
