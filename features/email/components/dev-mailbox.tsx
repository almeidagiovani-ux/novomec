"use client";

import { ExternalLink, Inbox, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

type Message = {
  id: string;
  recipient: string;
  subject: string;
  createdAt: string;
  code: string | null;
  actionUrl: string | null;
};

export function DevMailbox() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const response = await fetch("/api/dev/mailbox", { cache: "no-store" });
    setMessages(response.ok ? ((await response.json()) as Message[]) : []);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void fetch("/api/dev/mailbox", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : []))
      .then((result: Message[]) => {
        if (!active) return;
        setMessages(result);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mt-6">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">{messages.length} mensagem(ns)</p>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
          Atualizar
        </Button>
      </div>
      <div className="mt-4 divide-y divide-border-subtle border-y border-border-subtle">
        {messages.map((message) => (
          <article key={message.id} className="py-4">
            <p className="text-xs font-semibold uppercase text-muted-foreground">{message.recipient}</p>
            <h2 className="mt-1 font-semibold">{message.subject}</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {new Date(message.createdAt).toLocaleString("pt-BR")}
            </p>
            <div className="mt-3 flex items-center gap-3">
              {message.code ? (
                <span className="font-mono text-xl font-bold tracking-[0.18em]">{message.code}</span>
              ) : null}
              {message.actionUrl ? (
                <a className="inline-flex items-center gap-1 text-sm font-semibold text-primary" href={message.actionUrl}>
                  Abrir <ExternalLink className="size-4" />
                </a>
              ) : null}
            </div>
          </article>
        ))}
        {!loading && messages.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            <Inbox className="mx-auto mb-3 size-6" />
            Nenhum e-mail local.
          </div>
        ) : null}
      </div>
    </div>
  );
}
