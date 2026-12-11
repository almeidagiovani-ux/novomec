import type { ProfileFunctionIcon } from "@/domain/profile-functions";

export function CategoryIcon({ name }: { name: ProfileFunctionIcon }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {name === "dining" && <>
        <path d="M7 4v7M11 4v7M15 4v7M7 11h8M11 11v17" />
        <path d="M23 4c-2.5 3-3 7-3 11h5V4M22.5 15v13" />
      </>}
      {name === "bar" && <>
        <path d="M4 6h24L18 17v10M14 27h8M9 11h14" />
        <path d="m24 4 3-2" />
      </>}
      {name === "kitchen" && <>
        <path d="M5 14h22l-2 12H7L5 14Z" />
        <path d="M3 14h26M11 14V9a5 5 0 0 1 10 0v5M12 5c-1-1-1-2 0-3M19 5c-1-1-1-2 0-3M11 20h10" />
      </>}
      {name === "operations" && <>
        <path d="m8 5 12 12M7 4l4-3 3 4-4 3-3-4Z" />
        <path d="m18 16 8 8-4 4-8-8M16 19l5-5M19 22l5-5M22 25l5-5" />
      </>}
      {name === "events" && <>
        <rect x="5" y="7" width="22" height="21" rx="3" />
        <path d="M10 4v6M22 4v6M5 13h22M11 19l2 2 4-4M22 20h.01" />
      </>}
    </svg>
  );
}
