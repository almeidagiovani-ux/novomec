import { privatePageMetadata } from "@/app/_lib/seo-metadata";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { readProfileForUser } from "@/server/profile";
import { listInterestsForWorker } from "@/server/vacancies";
import { requestConversationAction } from "@/app/conversas/actions";
import styles from "../vacancies.module.css";

export const metadata = privatePageMetadata;

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "medium" })
    .format(new Date(`${value}T12:00:00-03:00`));
}

function formatAmount(cents: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

export default async function MyInterestsPage({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const [session, query] = await Promise.all([auth(), searchParams]);
  if (!session?.user?.id) redirect("/entrar");
  const viewerId = session.user.id;
  const profile = await readProfileForUser(session.user.id);
  if (!profile?.worker) redirect("/conta/perfil");
  const items = await listInterestsForWorker(session.user.id);
  const now = new Date();

  return <section className={styles.page}>
    <Link className={styles.back} href="/vagas">← Voltar às vagas abertas</Link>
    <header className={styles.intro}>
      <p className={styles.eyebrow}>Área de quem trabalha</p>
      <h1>Minhas candidaturas</h1>
      <p>Acompanhe os interesses que enviou e retire um enquanto a vaga ainda estiver aberta.</p>
    </header>
    {query.erro === "conversa" && <p className={styles.formError} role="alert">Não foi possível solicitar ou alterar a conversa. Confira se a candidatura ainda está ativa e atualize a página.</p>}
    {items.length ? <div className={styles.grid}>
      {items.map((item) => {
        const open = item.vacancyStatus === "aberta" && item.closesAt > now;
        const label = item.commitmentStatus === "cancelado_antes_inicio" ? "Compromisso cancelado antes do início" : item.status === "selecionado" ? item.commitmentStatus === "confirmado" ? "Compromisso confirmado" : "Você foi selecionado · aceite pendente" : item.status === "retirado" ? "Interesse retirado" : item.vacancyStatus === "fechada_com_alguem" ? "Vaga preenchida" : open ? "Vaga aberta · interesse registrado" : "Vaga cancelada ou com prazo vencido";
        return <article className={styles.card} key={item.id}>
          <div className={styles.cardTop}><span className={styles.badge}>{item.type === "diaria" ? "Diária" : "Vaga fixa"}</span><span>{label}</span></div>
          <h2>{item.title}</h2>
          <p className={styles.business}>{item.establishmentName}</p>
          <div className={styles.details}><span>{item.functionName}</span><span>{item.neighborhood} · {item.city}</span><span>{formatDate(item.workDate)}</span><span>{item.startsAt.slice(0, 5)}–{item.endsAt.slice(0, 5)}{item.endsNextDay ? " (+1 dia)" : ""}</span></div>
          <footer className={styles.cardFooter}>
            <span className={styles.payment}>{formatAmount(item.amountCents)}{item.type === "diaria" ? " por diária" : " por período inicial"}</span>
            {item.status === "selecionado" && <Link className={styles.primary} href="/compromissos">{item.commitmentStatus === "cancelado_antes_inicio" ? "Ver histórico do compromisso" : "Ver e responder à proposta"}</Link>}
            {item.status === "ativo" && open && <Link className={styles.secondary} href={`/vagas/${item.vacancyId}`}>Ver vaga e retirar interesse</Link>}
          </footer>
          {item.conversationId ? <div className={styles.conversationBox}>
            <h3>Conversa</h3>
            <p>{item.conversationStatus === "solicitada"
              ? item.requestedByUserId === viewerId ? "Aguardando resposta da outra parte." : "Responda à solicitação de conversa."
              : item.conversationStatus === "aceita" ? "Conversa aceita. Mensagens internas disponíveis."
              : item.conversationStatus === "recusada" ? "A solicitação foi recusada."
              : "A conversa foi encerrada."}</p>
            <Link className={styles.secondary} href={`/conversas/${item.conversationId}`}>{item.conversationStatus === "solicitada" && item.requestedByUserId !== viewerId ? "Responder à solicitação" : item.conversationStatus === "aceita" ? "Abrir mensagens" : "Ver histórico"}</Link>
          </div> : (item.status === "ativo" || item.status === "selecionado") && <form className={styles.conversationBox} action={requestConversationAction}>
            <input type="hidden" name="interestId" value={item.id} />
            <input type="hidden" name="returnTo" value="/vagas/interesses" />
            <h3>Solicitar conversa</h3>
            <p>O interesse ou a seleção não autorizam conversa automaticamente. A outra parte precisa aceitar este pedido.</p>
            <button className={styles.secondary} type="submit">Solicitar conversa</button>
          </form>}
        </article>;
      })}
    </div> : <div className={styles.empty}><h2>Você ainda não demonstrou interesse</h2><p>Abra uma vaga, confira horário e pagamento e envie seu interesse quando o perfil combinar.</p><Link className={styles.primary} href="/vagas">Encontrar vagas abertas</Link></div>}
  </section>;
}
