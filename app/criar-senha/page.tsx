import type { Metadata } from "next";
import { Suspense } from "react";

import { OnboardingHeader } from "@/features/registration/components/onboarding-header";
import { PasswordSetupForm } from "@/features/registration/components/password-setup-form";

export const metadata: Metadata = { title: "Criar senha | Novomec" };

export default function PasswordSetupPage() {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-8 sm:py-12">
      <OnboardingHeader current={3} />
      <h1 className="mt-6 text-2xl font-bold">Proteja sua conta</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Sua senha nunca será enviada por e-mail.
      </p>
      <Suspense fallback={<p className="mt-6 text-sm text-muted-foreground">Preparando...</p>}>
        <PasswordSetupForm />
      </Suspense>
    </main>
  );
}
