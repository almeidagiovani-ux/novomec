import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PublicApproval } from "@/features/service-order/components/public-approval";
import { getPublicServiceOrder } from "@/features/service-order/service-order.service";

export const metadata: Metadata = {
  title: "Orcamento | Novomec",
  robots: { index: false, follow: false },
};

export default async function PublicEstimatePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const token = (await params).token;
  const order = await getPublicServiceOrder(token);
  if (!order) notFound();

  return <PublicApproval token={token} initialOrder={order} />;
}
