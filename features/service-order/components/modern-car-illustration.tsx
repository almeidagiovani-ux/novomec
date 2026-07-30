import { cn } from "@/lib/utils";

export function ModernCarIllustration({
  className,
  approved = 0,
  refused = 0,
}: {
  className?: string;
  approved?: number;
  refused?: number;
}) {
  const accent = approved > 0 ? "#6f8f68" : refused > 0 ? "#d9792b" : "#d9aa2b";

  return (
    <svg
      viewBox="0 0 640 300"
      role="img"
      aria-label="Ilustracao lateral de um automovel moderno"
      className={cn("h-auto w-full", className)}
    >
      <path d="M74 237h492" stroke="#514a43" strokeWidth="3" strokeLinecap="round" />
      <path
        d="M78 207c3-30 20-52 52-64l76-20 52-53c18-19 42-29 69-29h77c32 0 59 13 79 38l40 49 48 14c28 9 42 30 42 62v12h-60c-4-42-33-69-74-69s-70 27-74 69H240c-4-42-33-69-74-69s-70 27-74 69H76l2-9Z"
        fill="#312d29"
        stroke={accent}
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <path
        d="m282 77-45 46h108V64h-18c-17 0-32 5-45 13Zm86-13v59h122l-31-39c-11-13-28-20-46-20h-45Z"
        fill="#26353a"
        stroke="#7391a1"
        strokeWidth="3"
      />
      <path d="M356 68v61" stroke="#7391a1" strokeWidth="3" />
      <path d="M249 147h254" stroke="#514a43" strokeWidth="3" strokeLinecap="round" />
      <path d="M356 146v60M476 145l16 60" stroke="#514a43" strokeWidth="3" />
      <path d="M316 162h25" stroke="#8c8177" strokeWidth="5" strokeLinecap="round" />
      <path d="M433 162h25" stroke="#8c8177" strokeWidth="5" strokeLinecap="round" />
      <path d="M91 181h42" stroke="#e6c65a" strokeWidth="10" strokeLinecap="round" />
      <path d="M550 174h37" stroke="#ad5145" strokeWidth="10" strokeLinecap="round" />
      <path d="m130 140-32 14m420-24 44 13" stroke={accent} strokeWidth="4" />
      {[166, 496].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="214" r="53" fill="#171615" stroke="#514a43" strokeWidth="5" />
          <circle cx={cx} cy="214" r="31" fill="#3d3935" stroke="#8c8177" strokeWidth="4" />
          <circle cx={cx} cy="214" r="10" fill={accent} />
          <path
            d={`M${cx} 184v60M${cx - 30} 214h60M${cx - 21} 193l42 42M${cx + 21} 193l-42 42`}
            stroke="#8c8177"
            strokeWidth="4"
          />
        </g>
      ))}
      <path d="M248 214h174" stroke={accent} strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}
