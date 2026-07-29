import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";

import { DevMailbox } from "@/features/email/components/dev-mailbox";

export const metadata: Metadata = { title: "E-mails locais | Novomec" };

export default async function DevMailboxPage() {
  const host = (await headers()).get("host")?.split(":")[0];
  const local =
    (host === "127.0.0.1" || host === "localhost") &&
    (process.env.EMAIL_PROVIDER?.trim().toLowerCase() || "local") === "local";
  if (!local) notFound();
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8 sm:py-12">
      <p className="text-xs font-semibold uppercase text-primary">Somente neste computador</p>
      <h1 className="mt-3 text-2xl font-bold">Caixa de e-mails local</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Ativações e recuperações geradas durante o desenvolvimento.
      </p>
      <DevMailbox />
    </main>
  );
}
