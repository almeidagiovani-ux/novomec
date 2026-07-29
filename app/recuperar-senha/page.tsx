import type { Metadata } from "next";

import { ForgotPasswordForm } from "@/features/auth/components/forgot-password-form";

export const metadata: Metadata = { title: "Recuperar senha | Novomec" };

export default function ForgotPasswordPage() {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-10 sm:py-14">
      <p className="text-xs font-semibold uppercase text-primary">Acesso seguro</p>
      <h1 className="mt-3 text-2xl font-bold">Recupere sua senha</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Informe o e-mail usado no cadastro da oficina.
      </p>
      <ForgotPasswordForm />
    </main>
  );
}
