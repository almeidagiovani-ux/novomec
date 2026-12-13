import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { selectCandidateAction } from "@/app/vagas/actions";
import { requestConversationAction } from "@/app/conversas/actions";
import { selectionBlockReason } from "@/domain/commitment-rules";
import { readProfileForUser } from "@/server/profile";
import { listActiveCandidatesForOwner } from "@/server/commitments";
import { workerCountsLabel } from "@/domain/trust";
import styles from "@/app/vagas/vacancies.module.css";

const levelLabel = { iniciante: "Iniciante", intermediario: "Intermediário", experiente: "Experiente" } as const;

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "full" })
    .format(new Date(`${value}T12:00:00-03:00`));
}

function formatAmount(cents: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

export default async function VacancyCandidatesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ erro?: string }>;
}) {
  const [{ id }, query, session] = await Promise.all([params, searchParams, auth()]);
  if (!session?.user?.id) redirect("/entrar");
  const profile = await readProfileForUser(session.user.id);
  if (!profile?.hirer) redirect("/conta/perfil");
  const result = await listActiveCandidatesForOwner(session.user.id, id);
  if (!result) notFound();

  const { vacancy, candidates } = result;
  const blockReason = selectionBlockReason({
    vacancy,
    interestStatus: "ativo",
    hirerUserId: session.user.id,
    workerUserId: "candidate",
  });
  const canSelect = vacancy.status === "aberta" && vacancy.closesAt > new Date() && vacancy.capacity === 1 && !blockReason;

  return <section className={styles.page}>
    <Link className={styles.back} href="/vagas/minhas">← Voltar às publicações</Link>
    <header className={styles.intro}>
      <p className={styles.eyebrow}>Área do contratante</p>
      <h1>Candidaturas recebidas</h1>
      <p>{vacancy.title} · {vacancy.functionName} · {formatDate(vacancy.workDate)} · {vacancy.startsAt.slice(0, 5)}–{vacancy.endsAt.slice(0, 5)}{vacancy.endsNextDay ? " (+1 dia)" : ""}</p>
      <p>Pagamento informado: <strong>{formatAmount(vacancy.amountCents)}{vacancy.type === "diaria" ? " por diária" : " pelo primeiro período"}</strong>. Ao selecionar uma pessoa, a vaga fecha e um compromisso é enviado para aceite. A conversa é solicitada separadamente e depende do aceite da outra parte.</p>
    </header>
    {query.erro === "selecao" && <p className={styles.formError} role="alert">Não foi possível concluir a seleção. A vaga pode ter mudado; atualize a página e tente novamente.</p>}
    {query.erro === "conversa" && <p className={styles.formError} role="alert">Não foi possível solicitar a conversa. A candidatura pode ter mudado ou pertencer a outra conta. Atualize a página e confira o estado.</p>}
    {vacancy.status !== "aberta" && <p className={styles.status} role="status">Esta vaga não está mais aberta para seleção.</p>}
    {vacancy.status === "aberta" && vacancy.closesAt <= new Date() && <p className={styles.status} role="status">O prazo desta vaga terminou. Não é possível selecionar candidaturas.</p>}
    {candidates.length ? <div className={styles.grid}>
      {candidates.map((candidate) => <article className={styles.card} key={candidate.interestId}>
        <div className={styles.cardTop}>
          <span className={styles.badge}>Interesse ativo</span>
          {candidate.demo && <span className={styles.demoBadge}>Demonstração local</span>}
        </div>
        <h2>{candidate.displayName || "Perfil profissional"}</h2>
        <p className={styles.business}>{candidate.functionName} · {levelLabel[candidate.experienceLevel]}</p>
        <p className={styles.nextStep}>{candidate.trustCounts ? workerCountsLabel(candidate.trustCounts) : "Sem histórico"}</p>
        <div className={styles.details}><span>{candidate.neighborhood || "Bairro não informado"} · {candidate.city}</span><span>Interesse recebido {new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(candidate.interestedAt)}</span></div>
        <footer className={styles.cardFooter}>
          <div className={styles.actions}>
            {canSelect ? <form action={selectCandidateAction}>
              <input type="hidden" name="vacancyId" value={vacancy.id} />
              <input type="hidden" name="interestId" value={candidate.interestId} />
              <button className={styles.primary} type="submit" aria-describedby={`select-${candidate.interestId}`}>Selecionar profissional</button>
              <p className={styles.mutedNote} id={`select-${candidate.interestId}`}>A seleção encerra a vaga e envia o combinado para {candidate.displayName || "esta pessoa"} aceitar.</p>
            </form> : <span className={styles.payment}>Seleção indisponível</span>}
            {candidate.conversationId ? <Link className={styles.secondary} href={`/conversas/${candidate.conversationId}`}>Ver conversa · {candidate.conversationStatus === "solicitada" ? "Pendente" : candidate.conversationStatus === "aceita" ? "Aceita" : candidate.conversationStatus === "recusada" ? "Recusada" : "Encerrada"}</Link> : <form action={requestConversationAction}>
              <input type="hidden" name="interestId" value={candidate.interestId} />
              <input type="hidden" name="returnTo" value={`/vagas/minhas/${vacancy.id}/candidaturas`} />
              <button className={styles.secondary} type="submit">Solicitar conversa</button>
              <p className={styles.mutedNote}>Não altera a candidatura nem cria um compromisso.</p>
            </form>}
          </div>
        </footer>
      </article>)}
    </div> : <div className={styles.empty}><h2>Nenhuma candidatura ativa</h2><p>Quando alguém demonstrar interesse nesta vaga, o perfil e a função informados aparecerão aqui.</p><Link className={styles.secondary} href="/vagas/minhas">Ver minhas publicações</Link></div>}
  </section>;
}
