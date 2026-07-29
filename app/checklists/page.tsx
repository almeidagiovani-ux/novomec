import type { Metadata } from "next";

import { ChecklistList } from "@/features/checklist/components/checklist-list";
import { requireOperationalPage } from "@/lib/auth/page-access";

export const metadata: Metadata = { title: "Checklists | Novomec" };

export default async function ChecklistsPage() {
  await requireOperationalPage();
  return <main className="px-0 py-6 sm:px-6 lg:px-8"><ChecklistList /></main>;
}
