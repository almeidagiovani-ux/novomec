import type { Metadata } from "next";
import Link from "next/link";

import { OnboardingHeader } from "@/features/registration/components/onboarding-header";
import { RegistrationForm } from "@/features/registration/components/registration-form";

export const metadata: Metadata = { title: "Criar oficina | Novomec" };

export default function RegistrationPage() {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-8 sm:py-12">
      <OnboardingHeader current={1} />
      <h1 className="mt-6 text-2xl font-bold">Cadastre sua oficina</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Sua empresa terá um espaço de dados próprio e isolado.
      </p>
      <RegistrationForm />
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Já possui acesso? <Link className="font-semibold text-primary" href="/login">Entrar</Link>
      </p>
    </main>
  );
}
