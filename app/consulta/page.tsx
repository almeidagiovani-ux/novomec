import type { Metadata } from "next";

import { VehicleSearch } from "@/features/vehicle-search/components/vehicle-search";
import { WhatsAppConnection } from "@/features/whatsapp/components/whatsapp-connection";
import { requireOperationalPage } from "@/lib/auth/page-access";

export const metadata: Metadata = {
  title: "Consulta | Novomec",
};

export default async function ConsultationPage() {
  await requireOperationalPage();
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="mb-5">
        <WhatsAppConnection />
      </div>
      <VehicleSearch />
    </div>
  );
}
