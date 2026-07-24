"use client";

import { AlertTriangle, Check, CircleDot, ScanLine } from "lucide-react";
import type { ReactNode } from "react";
import { useMemo, useState } from "react";

import { cn } from "@/lib/utils";
import type { ChecklistItem } from "../types";

type SectionState = {
  name: string;
  total: number;
  completed: number;
  attention: number;
  state: "pendente" | "andamento" | "concluido" | "atencao";
  color: string;
};

const SECTION_ORDER = [
  "Motor e fluidos",
  "Filtros",
  "Freios e suspensão",
  "Pneus e rodas",
  "Elétrica e visibilidade",
  "Segurança e acabamento",
] as const;

const STATE_COLORS = {
  pendente: "#514a43",
  andamento: "#d9792b",
  concluido: "#6f8f68",
  atencao: "#ad5145",
} as const;

function sectionId(section: string): string {
  return section.replace(/\W+/g, "-").toLowerCase();
}

function buildSectionState(name: string, items: ChecklistItem[]): SectionState {
  const sectionItems = items.filter((item) => item.secao === name);
  const completed = sectionItems.filter((item) => item.status !== "pendente").length;
  const attention = sectionItems.filter((item) => item.status === "atencao").length;
  const state =
    attention > 0
      ? "atencao"
      : completed === 0
        ? "pendente"
        : completed === sectionItems.length
          ? "concluido"
          : "andamento";
  return {
    name,
    total: sectionItems.length,
    completed,
    attention,
    state,
    color: STATE_COLORS[state],
  };
}

function ZoneLink({
  section,
  children,
  onSelect,
  onNavigate,
}: {
  section: SectionState;
  children: ReactNode;
  onSelect: (section: SectionState) => void;
  onNavigate?: (section: string) => void;
}) {
  return (
    <a
      href={`#${sectionId(section.name)}`}
      aria-label={`${section.name}: ${section.completed} de ${section.total} verificados${section.attention ? `, ${section.attention} com atenção` : ""}`}
      onClick={(event) => {
        onSelect(section);
        if (onNavigate) {
          event.preventDefault();
          onNavigate(section.name);
        }
      }}
      onFocus={() => onSelect(section)}
      className="group outline-none"
    >
      <title>{section.name}</title>
      {children}
    </a>
  );
}

function Wheel({
  x,
  y,
  tire,
  brake,
  onSelect,
  onNavigate,
}: {
  x: number;
  y: number;
  tire: SectionState;
  brake: SectionState;
  onSelect: (section: SectionState) => void;
  onNavigate?: (section: string) => void;
}) {
  return (
    <g>
      <ZoneLink section={tire} onSelect={onSelect} onNavigate={onNavigate}>
        <rect
          x={x}
          y={y}
          width="52"
          height="116"
          rx="20"
          fill="#171615"
          stroke={tire.color}
          strokeWidth="8"
          className="transition-all duration-200 group-hover:brightness-125 group-focus:brightness-125"
        />
        <path
          d={`M${x + 12} ${y + 20}h28M${x + 12} ${y + 42}h28M${x + 12} ${y + 74}h28M${x + 12} ${y + 96}h28`}
          stroke="#514a43"
          strokeWidth="5"
          strokeLinecap="round"
          pointerEvents="none"
        />
      </ZoneLink>
      <ZoneLink section={brake} onSelect={onSelect} onNavigate={onNavigate}>
        <circle
          cx={x + 26}
          cy={y + 58}
          r="17"
          fill="#24211f"
          stroke={brake.color}
          strokeWidth="7"
          className="transition-all duration-200 group-hover:brightness-125 group-focus:brightness-125"
        />
        <circle cx={x + 26} cy={y + 58} r="5" fill={brake.color} pointerEvents="none" />
      </ZoneLink>
    </g>
  );
}

export function InteractiveVehicleMap({
  items,
  compact = false,
  onSectionSelect,
}: {
  items: ChecklistItem[];
  compact?: boolean;
  onSectionSelect?: (section: string) => void;
}) {
  const sections = useMemo(
    () => SECTION_ORDER.map((name) => buildSectionState(name, items)),
    [items],
  );
  const byName = Object.fromEntries(sections.map((section) => [section.name, section])) as Record<
    (typeof SECTION_ORDER)[number],
    SectionState
  >;
  const [selectedName, setSelectedName] = useState<string>("Motor e fluidos");
  const selected =
    sections.find((section) => section.name === selectedName) ?? byName["Motor e fluidos"];
  const select = (section: SectionState) => setSelectedName(section.name);
  const hasAttention = sections.some((section) => section.attention > 0);

  return (
    <section className="overflow-hidden border-y border-workflow-checklist/35 bg-card sm:rounded-md sm:border">
      <div className="flex items-center justify-between gap-3 border-b border-border-subtle px-4 py-3">
        <div>
          <div className="flex items-center gap-2">
            <ScanLine className="size-5 text-workflow-checklist" aria-hidden="true" />
            <h2 className="font-semibold text-foreground">Mapa da inspeção</h2>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {hasAttention ? "Existem pontos que exigem atenção." : "Visão geral do veículo."}
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-muted-foreground" aria-label="Legenda">
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full bg-success" /> Concluído
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full bg-critical-hover" /> Atenção
          </span>
        </div>
      </div>

      <div className={cn("relative mx-auto max-w-md", compact ? "px-6 py-2" : "px-5 py-4")}>
        <svg
          viewBox="0 0 400 680"
          role="img"
          aria-label="Automóvel interativo com as áreas do checklist"
          className={cn(
            "mx-auto h-auto w-full drop-shadow-2xl",
            compact ? "max-h-[250px]" : "max-h-[520px]",
          )}
        >
          <defs>
            <pattern id="novomec-grid" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M20 0H0V20" fill="none" stroke="#3c3732" strokeWidth="0.7" />
            </pattern>
          </defs>

          <rect x="0" y="0" width="400" height="680" rx="28" fill="url(#novomec-grid)" opacity="0.45" />
          <path d="M36 130h328M36 550h328" stroke="#514a43" strokeWidth="1" strokeDasharray="7 9" />
          <path d="M200 18v644" stroke="#3c3732" strokeWidth="1" strokeDasharray="5 12" />

          <Wheel x={44} y={126} tire={byName["Pneus e rodas"]} brake={byName["Freios e suspensão"]} onSelect={select} onNavigate={onSectionSelect} />
          <Wheel x={304} y={126} tire={byName["Pneus e rodas"]} brake={byName["Freios e suspensão"]} onSelect={select} onNavigate={onSectionSelect} />
          <Wheel x={44} y={454} tire={byName["Pneus e rodas"]} brake={byName["Freios e suspensão"]} onSelect={select} onNavigate={onSectionSelect} />
          <Wheel x={304} y={454} tire={byName["Pneus e rodas"]} brake={byName["Freios e suspensão"]} onSelect={select} onNavigate={onSectionSelect} />

          <path
            d="M139 36C113 54 101 88 98 126L82 225V463l18 91c5 41 23 70 54 88h92c31-18 49-47 54-88l18-91V225l-16-99c-3-38-15-72-41-90-36-15-86-15-122 0Z"
            fill="#2b2825"
            stroke="#6a6057"
            strokeWidth="4"
          />
          <path
            d="M123 239 105 279v168l18 45 36-26V263Z"
            fill="#24211f"
            stroke="#514a43"
            strokeWidth="2"
          />
          <path
            d="m277 239 18 40v168l-18 45-36-26V263Z"
            fill="#24211f"
            stroke="#514a43"
            strokeWidth="2"
          />

          <ZoneLink section={byName["Motor e fluidos"]} onSelect={select} onNavigate={onSectionSelect}>
            <path
              d="M132 68c20-22 116-22 136 0l24 137-30 31H138l-30-31Z"
              fill={byName["Motor e fluidos"].color}
              fillOpacity="0.32"
              stroke={byName["Motor e fluidos"].color}
              strokeWidth="4"
              className="transition-all duration-200 group-hover:fill-opacity-50 group-focus:fill-opacity-50"
            />
            <path
              d="M151 106h98l18 86-20 19h-94l-20-19Z"
              fill="#24211f"
              stroke={byName["Motor e fluidos"].color}
              strokeWidth="2"
              pointerEvents="none"
            />
            <path d="M175 126h50v57h-50zM158 144h17m50 0h17" fill="none" stroke={byName["Motor e fluidos"].color} strokeWidth="7" strokeLinecap="round" pointerEvents="none" />
            <text x="200" y="226" textAnchor="middle" fill="#f4f0e8" fontSize="13" fontWeight="700" pointerEvents="none">MOTOR</text>
          </ZoneLink>

          <ZoneLink section={byName["Filtros"]} onSelect={select} onNavigate={onSectionSelect}>
            <g className="transition-all duration-200 group-hover:brightness-125 group-focus:brightness-125">
              <rect x="119" y="164" width="30" height="50" rx="7" fill="#24211f" stroke={byName["Filtros"].color} strokeWidth="4" />
              <path d="M126 176h16m-16 9h16m-16 9h16m-16 9h16" stroke={byName["Filtros"].color} strokeWidth="3" />
              <circle cx="274" cy="184" r="20" fill="#24211f" stroke={byName["Filtros"].color} strokeWidth="4" />
              <path d="M264 176h20m-20 8h20m-20 8h20" stroke={byName["Filtros"].color} strokeWidth="3" />
            </g>
          </ZoneLink>

          <ZoneLink section={byName["Segurança e acabamento"]} onSelect={select} onNavigate={onSectionSelect}>
            <path
              d="m151 251-29 48v129l38 39h80l38-39V299l-29-48Z"
              fill={byName["Segurança e acabamento"].color}
              fillOpacity="0.28"
              stroke={byName["Segurança e acabamento"].color}
              strokeWidth="4"
              className="transition-all duration-200 group-hover:fill-opacity-45 group-focus:fill-opacity-45"
            />
            <path d="M164 317h72v108h-72z" fill="#1f2629" stroke="#587585" strokeWidth="3" pointerEvents="none" />
            <path d="M200 317v108M164 371h72" stroke="#587585" strokeWidth="2" pointerEvents="none" />
            <path d="M144 286h112l-17-35h-78Z" fill="#243038" stroke="#7391a1" strokeWidth="3" pointerEvents="none" />
            <text x="200" y="450" textAnchor="middle" fill="#f4f0e8" fontSize="12" fontWeight="700" pointerEvents="none">CABINE</text>
          </ZoneLink>

          <ZoneLink section={byName["Elétrica e visibilidade"]} onSelect={select} onNavigate={onSectionSelect}>
            <g className="transition-all duration-200 group-hover:brightness-125 group-focus:brightness-125">
              <path d="M123 82c9-17 22-28 38-35l7 33-40 25Z" fill={byName["Elétrica e visibilidade"].color} fillOpacity="0.8" stroke={byName["Elétrica e visibilidade"].color} strokeWidth="3" />
              <path d="M277 82c-9-17-22-28-38-35l-7 33 40 25Z" fill={byName["Elétrica e visibilidade"].color} fillOpacity="0.8" stroke={byName["Elétrica e visibilidade"].color} strokeWidth="3" />
              <path d="M144 286h112l-17-35h-78Z" fill={byName["Elétrica e visibilidade"].color} fillOpacity="0.2" stroke={byName["Elétrica e visibilidade"].color} strokeWidth="4" />
              <path d="M127 582c8 18 20 30 36 39l7-34-39-27ZM273 582c-8 18-20 30-36 39l-7-34 39-27Z" fill={byName["Elétrica e visibilidade"].color} fillOpacity="0.7" stroke={byName["Elétrica e visibilidade"].color} strokeWidth="3" />
            </g>
          </ZoneLink>

          <path d="M130 519h140l20 54-33 42H143l-33-42Z" fill="#24211f" stroke="#514a43" strokeWidth="3" />
          <path d="M151 538h98" stroke="#6a6057" strokeWidth="3" strokeLinecap="round" />
          <circle cx="200" cy="578" r="13" fill="#1f1d1b" stroke="#6a6057" strokeWidth="3" />

          {hasAttention ? (
            <g pointerEvents="none" className="motion-safe:animate-pulse">
              <circle cx="334" cy="72" r="22" fill="#3a2321" stroke="#ad5145" strokeWidth="3" />
              <path d="M334 59v17m0 8v1" stroke="#f4f0e8" strokeWidth="5" strokeLinecap="round" />
            </g>
          ) : null}
        </svg>
      </div>

      <div className="border-t border-border-subtle bg-surface-elevated px-4 py-3" aria-live="polite">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            {selected.state === "atencao" ? (
              <AlertTriangle className="size-4 shrink-0 text-critical-hover" aria-hidden="true" />
            ) : selected.state === "concluido" ? (
              <Check className="size-4 shrink-0 text-success" aria-hidden="true" />
            ) : (
              <CircleDot className="size-4 shrink-0 text-workflow-checklist" aria-hidden="true" />
            )}
            <strong className="truncate text-sm">{selected.name}</strong>
          </div>
          <span className="shrink-0 text-xs font-semibold text-muted-foreground">
            {selected.completed}/{selected.total}
            {selected.attention ? ` · ${selected.attention} atenção` : ""}
          </span>
        </div>
      </div>

      {!compact ? <div className="grid grid-cols-2 gap-px bg-border-subtle sm:grid-cols-3">
        {sections.map((section) => (
          <a
            key={section.name}
            href={`#${sectionId(section.name)}`}
            onClick={() => select(section)}
            className={cn(
              "flex min-h-12 items-center justify-between gap-2 bg-card px-3 py-2 text-left text-xs font-semibold outline-none transition-colors hover:bg-surface-elevated focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
              selected.name === section.name && "bg-surface-selected",
            )}
          >
            <span className="min-w-0 leading-4">{section.name}</span>
            <span
              className="flex size-7 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold"
              style={{ borderColor: section.color, color: section.color }}
            >
              {section.completed}/{section.total}
            </span>
          </a>
        ))}
      </div> : null}
    </section>
  );
}
