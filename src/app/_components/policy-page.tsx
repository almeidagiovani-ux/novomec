import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./policy-page.module.css";

export function PolicyPage({ title, children, version, showStatus = true }: { title: string; children: ReactNode; version?: string; showStatus?: boolean }) {
  return <article className={styles.page}>
    <Link href="/">Voltar para o início</Link>
    <header>
      {showStatus && <p>{version ? `Versão ${version}` : "Rascunho para revisão"}</p>}
      <h1>{title}</h1>
    </header>
    {children}
  </article>;
}
