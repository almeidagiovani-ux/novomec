import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ServiceOrderWorkspace } from "@/features/service-order/components/service-order-workspace";
import { requireOperationalPage } from "@/lib/auth/page-access";

export const metadata: Metadata = { title: "Ordem de serviço | Novomec" };

export default async function ServiceOrderPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOperationalPage();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  return <main className="px-0 py-5 sm:px-6 lg:px-8"><ServiceOrderWorkspace id={id} /></main>;
}
