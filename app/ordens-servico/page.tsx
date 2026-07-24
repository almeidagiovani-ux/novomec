import type { Metadata } from "next";

import { ServiceOrderList } from "@/features/service-order/components/service-order-list";

export const metadata: Metadata = { title: "Ordens de serviço | Novomec" };

export default function ServiceOrdersPage() {
  return <main className="px-0 py-6 sm:px-6 lg:px-8"><ServiceOrderList /></main>;
}
