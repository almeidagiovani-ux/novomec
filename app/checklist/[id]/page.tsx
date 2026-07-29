import type { Metadata } from "next";

import { ChecklistWorkspace } from "@/features/checklist/components/checklist-workspace";
import { requireOperationalPage } from "@/lib/auth/page-access";

export const metadata: Metadata = { title: "Checklist | Novomec" };

export default async function ChecklistPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOperationalPage();
  return (
    <main className="px-0 py-5 sm:px-6 lg:px-8">
      <ChecklistWorkspace id={(await params).id} />
    </main>
  );
}
