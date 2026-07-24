import type { Metadata } from "next";

import { ChecklistList } from "@/features/checklist/components/checklist-list";

export const metadata: Metadata = { title: "Checklists | Novomec" };

export default function ChecklistsPage() {
  return <main className="px-0 py-6 sm:px-6 lg:px-8"><ChecklistList /></main>;
}
