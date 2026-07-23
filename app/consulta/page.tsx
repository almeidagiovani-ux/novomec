import type { Metadata } from "next";

import { VehicleSearch } from "@/features/vehicle-search/components/vehicle-search";

export const metadata: Metadata = {
  title: "Consulta | Novomec",
};

export default function ConsultationPage() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <VehicleSearch />
    </div>
  );
}
