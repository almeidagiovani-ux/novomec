import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { readProfileForUser } from "@/server/profile";
import { groupOwnerVacancies, ownerVacancyView } from "@/domain/discovery";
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
  const groups = groupOwnerVacancies(items, now);
  const renderCard = (item: (typeof items)[number]) => {
    const view = ownerVacancyView(item, now);
    return <article className={styles.card} key={item.id}>
      <div className={styles.cardTop}><span className={styles.stateTag} data-tone={view.tone}>{view.label}</span><span>{item.type === "diaria" ? "Diária" : "Vaga fixa"}</span></div>
      <h2>{item.title}</h2>
      <div className={styles.details}><span>{item.functionName}</span><span>{formatDate(item.workDate)}</span><span>{item.startsAt.slice(0, 5)}–{item.endsAt.slice(0, 5)}</span></div>
      <footer className={styles.cardFooter}><span className={styles.payment}>{formatAmount(item.amountCents)}{item.type === "diaria" ? " por diária" : " por período"}</span>
        {view.group === "abertas" && <div className={styles.actions}>
          <Link className={styles.primary} href={`/vagas/minhas/${item.id}/candidaturas`}>Ver candidaturas</Link>
          <form action={closeVacancyAction}>
            <input type="hidden" name="vacancyId" value={item.id} />
            <button className={styles.close} type="submit" aria-describedby={`cancel-${item.id}`}>Cancelar publicação</button>
            <p className={styles.mutedNote} id={`cancel-${item.id}`}>A vaga sai da lista e deixa de receber interesse.</p>
          </form>
        </div>}
        {item.status === "fechada_com_alguem" && <Link className={styles.secondary} href="/compromissos">{view.group === "andamento" ? "Acompanhar compromisso" : "Ver histórico"}</Link>}
      </footer>
    </article>;
  };

  return <section className={styles.page}>
    <Link className={styles.back} href="/vagas">← Voltar para vagas abertas</Link>
    <header className={styles.intro}>
      <p className={styles.eyebrow}>Área do contratante</p>
      <h1>Minhas vagas</h1>
      <p>Próximos turnos primeiro. Abra as candidaturas de cada vaga aberta para selecionar quem vai trabalhar.</p>
      <div className={styles.actions}><Link className={styles.primary} href="/vagas/nova">Publicar outra vaga</Link></div>
    </header>
    {items.length ? <>
      {([["abertas", "Recebendo candidaturas"], ["andamento", "Em andamento"], ["encerradas", "Encerradas"]] as const).map(([key, title]) => groups[key].length > 0 && <section key={key} aria-labelledby={`grupo-${key}`}>
        <h2 className={styles.groupTitle} id={`grupo-${key}`}>{title} <span>{groups[key].length}</span></h2>
        <div className={styles.grid}>{groups[key].map(renderCard)}</div>
      </section>)}
    </> : <div className={styles.empty}><h2>Você ainda não publicou vagas</h2><p>Uma publicação real aparecerá aqui e na lista aberta.</p><Link className={styles.primary} href="/vagas/nova">Criar primeira vaga</Link></div>}
  </section>;
}
