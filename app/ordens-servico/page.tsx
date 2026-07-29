import type { Metadata } from "next";

import { ServiceOrderList } from "@/features/service-order/components/service-order-list";
import { requireOperationalPage } from "@/lib/auth/page-access";

export const metadata: Metadata = { title: "Ordens de serviço | Novomec" };

export default async function ServiceOrdersPage() {
  await requireOperationalPage();
  return <main className="px-0 py-6 sm:px-6 lg:px-8"><ServiceOrderList /></main>;
}
