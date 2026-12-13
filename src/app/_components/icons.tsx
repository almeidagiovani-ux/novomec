export type IconName = "work" | "publish" | "worker" | "hirer" | "pin" | "clock" | "money" | "calendar" | "arrow"
  | "home" | "search" | "heart" | "list" | "chat" | "bell"
  | "user" | "plus" | "lock" | "logout" | "shield" | "chevron" | "filter" | "check" | "phone" | "map" | "sliders" | "camera" | "store";

export function Icon({
  name,
  size = 20,
  className,
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
    >
      {name === "work" && <>
        <rect x="3" y="7" width="18" height="13" rx="2.5" />
        <path d="M8 7V5.5A1.5 1.5 0 0 1 9.5 4h5A1.5 1.5 0 0 1 16 5.5V7M3 12h18m-10-1v3h2v-3" />
      </>}
      {name === "publish" && <>
        <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
        <path d="M12 8v8m-4-4h8" />
      </>}
      {name === "worker" && <>
        <circle cx="12" cy="8" r="3.25" />
        <path d="M5 20a7 7 0 0 1 14 0" />
      </>}
      {name === "hirer" && <>
        <path d="M4 21h16M6 21V6h12v15M9 9h2m2 0h2m-6 4h2m2 0h2m-6 8v-4h4v4" />
      </>}
      {name === "pin" && <>
        <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
        <circle cx="12" cy="10" r="2.5" />
      </>}
      {name === "clock" && <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3.25 2" />
      </>}
      {name === "money" && <>
        <circle cx="12" cy="12" r="9" />
        <path d="M15 8.5c-.6-.7-1.5-1-2.7-1-1.5 0-2.4.8-2.4 1.9 0 3 5.2 1.4 5.2 4.4 0 1.1-.9 2-2.7 2-1.2 0-2.3-.4-3-1.2M12 6v12" />
      </>}
      {name === "calendar" && <>
        <rect x="3.5" y="5" width="17" height="16" rx="2.5" />
        <path d="M8 3v4m8-4v4M4 9h16m-12 4h2m3 0h2m-7 4h2" />
      </>}
      {name === "arrow" && <path d="M4 12h15m-6-6 6 6-6 6" />}
      {name === "home" && <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1Z" />}
      {name === "search" && <>
        <circle cx="11" cy="11" r="6.5" />
        <path d="m16 16 4.5 4.5" />
      </>}
      {name === "heart" && <path d="M12 20s-7.5-4.6-7.5-10A4.25 4.25 0 0 1 12 7.4 4.25 4.25 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z" />}
      {name === "list" && <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />}
      {name === "chat" && <path d="M20 12a7.5 7.5 0 0 1-11 6.6L4 20l1.4-4.6A7.5 7.5 0 1 1 20 12Z" />}
      {name === "user" && <>
        <circle cx="12" cy="8" r="3.5" />
        <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
      </>}
      {name === "plus" && <path d="M12 5v14M5 12h14" />}
      {name === "lock" && <>
        <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
        <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5M12 14.5v2.5" />
      </>}
      {name === "logout" && <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10" />}
      {name === "shield" && <path d="M12 3.5 19 6v5.5c0 4.4-3 7.7-7 9-4-1.3-7-4.6-7-9V6Zm-3 8.5 2 2 4-4" />}
      {name === "chevron" && <path d="m9.5 6 6 6-6 6" />}
      {name === "filter" && <path d="M4 6h16M7 12h10M10 18h4" />}
      {name === "check" && <path d="m5 12.5 4.5 4.5L19 7.5" />}
      {name === "phone" && <path d="M6.5 3.5h3l1.5 4.5-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4.5 1.5v3a2 2 0 0 1-2 2A16.5 16.5 0 0 1 4.5 5.5a2 2 0 0 1 2-2Z" />}
      {name === "map" && <path d="M9 4.5 3.5 6.5v13L9 17.5l6 2 5.5-2v-13L15 6.5l-6-2Zm0 0v13m6-11v13" />}
      {name === "sliders" && <path d="M4 7h9m4 0h3M4 17h3m4 0h9M15 5v4M9 15v4" />}
      {name === "camera" && <>
        <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.5-2.5h6L16.5 7h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5Z" />
        <circle cx="12" cy="13" r="3.25" />
      </>}
      {name === "store" && <path d="M4 9.5 5.5 4.5h13L20 9.5M4 9.5h16M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M5.5 12.5V20h13v-7.5M10 20v-4.5h4V20" />}
      {name === "bell" && <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15Zm4 4h4" />}
    </svg>
  );
}
