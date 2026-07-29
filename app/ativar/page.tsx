import type { Metadata } from "next";
import { Suspense } from "react";

import { ActivationForm } from "@/features/registration/components/activation-form";
import { OnboardingHeader } from "@/features/registration/components/onboarding-header";

export const metadata: Metadata = { title: "Confirmar e-mail | Novomec" };

export default function ActivationPage() {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-8 sm:py-12">
      <OnboardingHeader current={2} />
      <h1 className="mt-6 text-2xl font-bold">Confirme seu e-mail</h1>
      <Suspense fallback={<p className="mt-6 text-sm text-muted-foreground">Carregando confirmação...</p>}>
        <ActivationForm />
      </Suspense>
    </main>
  );
}
