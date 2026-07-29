import type { Metadata } from "next";

import { RegistrationForm } from "@/features/registration/components/registration-form";
import { requirePlatformAdminPage } from "@/lib/auth/page-access";

export const metadata: Metadata = { title: "Nova oficina | Novomec" };

export default async function AdminRegistrationPage() {
  await requirePlatformAdminPage();
  return (
    <main className="mx-auto w-full max-w-md px-4 py-8 sm:py-12">
      <p className="text-xs font-semibold uppercase text-primary">Administração Novomec</p>
      <h1 className="mt-3 text-2xl font-bold">Cadastrar nova oficina</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        O responsável receberá a confirmação e criará a própria senha.
      </p>
      <RegistrationForm endpoint="/api/admin/registration" submitLabel="Enviar ativação" />
    </main>
  );
}
