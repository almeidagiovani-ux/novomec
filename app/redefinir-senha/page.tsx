import type { Metadata } from "next";
import { Suspense } from "react";

import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";

export const metadata: Metadata = { title: "Nova senha | Novomec" };

export default function ResetPasswordPage() {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-10 sm:py-14">
      <p className="text-xs font-semibold uppercase text-primary">Acesso seguro</p>
      <h1 className="mt-3 text-2xl font-bold">Crie uma nova senha</h1>
      <Suspense fallback={<p className="mt-6 text-sm text-muted-foreground">Validando link...</p>}>
        <ResetPasswordForm />
      </Suspense>
    </main>
  );
}
