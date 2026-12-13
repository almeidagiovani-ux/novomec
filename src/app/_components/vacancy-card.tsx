import Link from "next/link";
import type { ReactNode } from "react";
import { dateChip, functionIconFor, shiftLabel } from "@/domain/app-shell";
import { CategoryIcon } from "./category-icon";
import { Icon } from "./icons";
import styles from "./vacancy-card.module.css";

export type VacancyCardItem = {
  id: string;
  title: string;
  functionSlug: string;
  functionName: string;
  establishmentName?: string | null;
  neighborhood: string;
  city: string;
  workDate: string;
  startsAt: string;
  endsAt: string;
  endsNextDay: boolean;
  amountCents: number;
  type: string;
  demo?: boolean;
};

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** Cartão de vaga da área logada: função, bairro, dia e horário, valor em destaque. */
export function VacancyCard({ item, now, href, headingLevel = 3, footer }: {
  item: VacancyCardItem; now: Date; href?: string; headingLevel?: 2 | 3; footer?: ReactNode;
}) {
  const chip = dateChip(item.workDate, now);
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return <article className={styles.card}>
    <span className={styles.icon} aria-hidden="true"><CategoryIcon name={functionIconFor(item.functionSlug)} /></span>
    <div className={styles.body}>
      <p className={styles.kicker}>
        <span>{item.functionName}</span>
        <span>· {item.type === "diaria" ? "Diária" : "Vaga fixa"}</span>
        {item.demo && <span className={styles.demo}>Demonstração</span>}
      </p>
      <Heading className={styles.title}><Link href={href ?? `/vagas/${item.id}`}>{item.title}</Link></Heading>
      {item.establishmentName && <p className={styles.business}>{item.establishmentName}</p>}
      <ul className={styles.meta}>
        <li><span className={styles.date} data-tone={chip.tone}><Icon name="calendar" size={14} />{chip.label}</span></li>
        <li><Icon name="clock" size={15} />{shiftLabel(item)}</li>
        <li><Icon name="pin" size={15} />{item.neighborhood} · {item.city}</li>
      </ul>
      {footer && <div className={styles.footer}>{footer}</div>}
    </div>
    <p className={styles.amount}><strong>{money.format(item.amountCents / 100)}</strong><span>{item.type === "diaria" ? "por diária" : "por período"}</span></p>
  </article>;
}
