import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6" aria-busy="true">
      <Skeleton className="h-40 w-full rounded-lg" />
      <Skeleton className="h-4 w-56 self-center" />
    </div>
  );
}
