import type { Metadata } from "next";

import { ChecklistWorkspace } from "@/features/checklist/components/checklist-workspace";

export const metadata: Metadata = { title: "Checklist | Novomec" };

export default async function ChecklistPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className="px-0 py-5 sm:px-6 lg:px-8">
      <ChecklistWorkspace id={(await params).id} />
    </main>
  );
}
