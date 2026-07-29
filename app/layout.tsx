import type { Metadata } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import { AppHeader } from "@/components/layout/app-header";
import { Toaster } from "@/components/ui/sonner";
import { BillingWarning } from "@/features/billing/components/billing-warning";
import {
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Novomec | Informação técnica para oficina",
  description:
    "Consulta de veículo, filtros e óleo por placa para oficina mecânica.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const session = await verifySessionToken(
    cookieStore.get(SESSION_COOKIE_NAME)?.value,
  );

  return (
    <html lang="pt-BR" className="dark">
      <body className="min-h-screen bg-background text-foreground antialiased">
        <div className="flex min-h-screen flex-col">
          <AppHeader username={session?.name ?? null} />
          {session?.billingWarning ? <BillingWarning type={session.billingWarning} /> : null}
          <main className="flex-1">{children}</main>
        </div>
        <Toaster position="top-center" richColors />
      </body>
    </html>
  );
}
