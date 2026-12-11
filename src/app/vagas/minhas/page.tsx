import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { readProfileForUser } from "@/server/profile";
import { listVacanciesForOwner } from "@/server/vacancies";
import { closeVacancyAction } from "../actions";
import styles from "../vacancies.module.css";

function formatAmount(cents: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "medium" })
    .format(new Date(`${value}T12:00:00-03:00`));
}

export default async function MyVacanciesPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/entrar");
  const profile = await readProfileForUser(session.user.id);
  if (!profile?.hirer) redirect("/conta/perfil");
  const items = await listVacanciesForOwner(session.user.id);
  const now = new Date();

  return <section className={styles.page}>
    <Link className={styles.back} href="/vagas">← Voltar para vagas abertas</Link>
    <header className={styles.intro}>
      <p className={styles.eyebrow}>Área do contratante</p>
      <h1>Minhas publicações</h1>
      <p>Acompanhe vagas abertas, canceladas e vencidas.</p>
      <div className={styles.actions}><Link className={styles.primary} href="/vagas/nova">Publicar outra vaga</Link></div>
    </header>
    {items.length ? <div className={styles.grid}>
      {items.map((item) => {
        const expired = item.status === "aberta" && item.closesAt <= now;
        const statusLabel = item.status === "cancelada" ? "Cancelada" : item.status === "fechada_com_alguem" ? item.commitmentStatus === "cancelado_antes_inicio" ? "Compromisso cancelado antes do início" : item.commitmentStatus === "confirmado" ? "Compromisso confirmado" : "Aguardando aceite" : expired ? "Prazo encerrado" : "Aberta";
        return <article className={styles.card} key={item.id}>
          <div className={styles.cardTop}><span className={styles.badge}>{item.type === "diaria" ? "Diária" : "Vaga fixa"}</span><span>{statusLabel}</span></div>
          <h2>{item.title}</h2>
          <div className={styles.details}><span>{item.functionName}</span><span>{formatDate(item.workDate)}</span><span>{item.startsAt.slice(0, 5)}–{item.endsAt.slice(0, 5)}</span></div>
          <footer className={styles.cardFooter}><span className={styles.payment}>{formatAmount(item.amountCents)}{item.type === "diaria" ? " por diária" : " por período"}</span>
            {item.status === "aberta" && !expired && <div className={styles.actions}>
              <Link className={styles.secondary} href={`/vagas/minhas/${item.id}/candidaturas`}>Ver candidaturas</Link>
              <form action={closeVacancyAction}><input type="hidden" name="vacancyId" value={item.id} /><button className={styles.close} type="submit">Cancelar publicação</button></form>
            </div>}
            {item.status === "fechada_com_alguem" && <Link className={styles.secondary} href="/compromissos">{item.commitmentStatus === "cancelado_antes_inicio" ? "Ver histórico do compromisso" : "Acompanhar compromisso"}</Link>}
          </footer>
        </article>;
      })}
    </div> : <div className={styles.empty}><h2>Você ainda não publicou vagas</h2><p>Uma publicação real aparecerá aqui e na lista aberta.</p><Link className={styles.primary} href="/vagas/nova">Criar primeira vaga</Link></div>}
  </section>;
}
