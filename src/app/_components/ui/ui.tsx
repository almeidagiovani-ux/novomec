// Peças reutilizáveis da área logada (docs/APP_SHELL.md). Sem estado: servem em Server Components.
// O Switch interativo fica em switch.tsx (client).

import Link from "next/link";
import type { ReactNode } from "react";
import { initialsOf } from "@/domain/app-shell";
import { Icon, type IconName } from "../icons";
import styles from "./ui.module.css";

export function Avatar({ name, size = "md" }: { name: string | null | undefined; size?: "sm" | "md" | "lg" }) {
  return <span className={styles.avatar} data-size={size} aria-hidden="true">{initialsOf(name)}</span>;
}

export type ChipTone = "neutral" | "primary" | "accent" | "success";

export function Chip({ icon, tone = "neutral", children }: { icon?: IconName; tone?: ChipTone; children: ReactNode }) {
  return <span className={styles.chip} data-tone={tone}>{icon && <Icon name={icon} size={15} />}{children}</span>;
}

/** Chip de filtro que é um link; aria-current="true" marca o filtro ligado. */
export function ChipLink({ href, icon, pressed, children, label }: { href: string; icon?: IconName; pressed?: boolean; children: ReactNode; label?: string }) {
  return <Link className={styles.chipLink} href={href} aria-current={pressed ? "true" : undefined} aria-label={label} scroll={false}>
    {icon && <Icon name={icon} size={16} />}{children}
  </Link>;
}

/** Linha de lista: ícone, título, subtítulo e uma ação à direita (ou chevron quando é link). */
export function ListRow({ icon, title, subtitle, href, action, tone }: {
  icon: IconName; title: ReactNode; subtitle?: ReactNode; href?: string; action?: ReactNode; tone?: "danger";
}) {
  const body = <>
    <span className={styles.rowIcon} aria-hidden="true"><Icon name={icon} size={20} /></span>
    <span className={styles.rowText}><span className={styles.rowTitle}>{title}</span>{subtitle && <span className={styles.rowSubtitle}>{subtitle}</span>}</span>
  </>;
  if (href) return <Link className={styles.row} data-tone={tone} href={href}>{body}<span className={styles.rowEnd} aria-hidden="true"><Icon name="chevron" size={18} /></span></Link>;
  return <div className={styles.row} data-tone={tone}>{body}{action && <span className={styles.rowEnd}>{action}</span>}</div>;
}

export type SegmentOption = { label: string; href: string; icon?: IconName; current: boolean };

/** Seletor segmentado feito de links (navegação). Para formulário, use SegmentedRadio. */
export function SegmentedLinks({ label, options }: { label: string; options: SegmentOption[] }) {
  return <nav className={styles.segmented} aria-label={label}>
    {options.map((option) => <Link key={option.href + option.label} href={option.href} aria-current={option.current ? "true" : undefined}>
      {option.icon && <Icon name={option.icon} size={16} />}{option.label}
    </Link>)}
  </nav>;
}

/** Interruptor que navega (filtro por URL). Enter ativa, como em qualquer link. */
export function SwitchLink({ href, checked, label, icon }: { href: string; checked: boolean; label: string; icon?: IconName }) {
  return <Link className={styles.switchRow} href={href} role="switch" aria-checked={checked} scroll={false}>
    {icon && <Icon name={icon} size={18} />}
    <span>{label}</span>
    <span className={styles.track} aria-hidden="true"><span className={styles.thumb} /></span>
  </Link>;
}

export function SectionTitle({ id, icon, children, action }: { id?: string; icon: IconName; children: ReactNode; action?: ReactNode }) {
  return <div className={styles.sectionTitle}>
    <h2 id={id}><span aria-hidden="true"><Icon name={icon} size={18} /></span>{children}</h2>
    {action}
  </div>;
}
