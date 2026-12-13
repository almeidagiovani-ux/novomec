import { privatePageMetadata } from "@/app/_lib/seo-metadata";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getWorkStart } from "@/domain/commitment-rules";
import { commitmentNextStep, groupCommitments } from "@/domain/discovery";
import { listCommitmentsForParticipant } from "@/server/commitments";
import { readProfileForUser } from "@/server/profile";
import { reportStatusesFor } from "@/server/trust";
import { isLateCancellation, reportStatusLabel } from "@/domain/trust";
import { acceptCommitmentAction, cancelCommitmentAction } from "./actions";
import { requestConversationAction } from "@/app/conversas/actions";
import { PhoneConsentPanel } from "@/app/contact-phone/phone-consent-panel";
import styles from "@/app/vagas/vacancies.module.css";

export const metadata = privatePageMetadata;

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "full" })
    .format(new Date(`${value}T12:00:00-03:00`));
}

function formatTimestamp(value: Date) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "medium", timeStyle: "short" }).format(value);
}

function formatAmount(cents: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

export default async function CommitmentsPage({ searchParams }: { searchParams: Promise<{ selecionado?: string; aceito?: string; cancelado?: string; conversa?: string; erro?: string; phoneStatus?: string; phoneContext?: string }> }) {
  const [session, query] = await Promise.all([auth(), searchParams]);
  if (!session?.user?.id) redirect("/entrar");
  const viewerId = session.user.id;
  const profile = await readProfileForUser(viewerId);
  if (!profile || (!profile.worker && !profile.hirer)) redirect("/conta/perfil");
  const items = await listCommitmentsForParticipant(viewerId);
  const now = new Date();
  const reportStatuses = await reportStatusesFor(viewerId, items, now);
  const groups = groupCommitments(items, now);
  // Relato pendente é uma ação: sobe para o primeiro grupo.
  for (const key of ["confirmados", "historico"] as const) {
    const pending = groups[key].filter((item) => reportStatuses.get(item.id) === "pendente");
    if (!pending.length) continue;
    groups[key] = groups[key].filter((item) => !pending.includes(item));
    groups.acao.push(...pending);
  }
  const renderCard = (item: (typeof items)[number]) => {
    const starts = getWorkStart(item);
    const canAccept = item.side === "trabalhador" && item.status === "aguardando_aceite" && starts !== null && starts > now;
    const acceptanceExpired = item.status === "aguardando_aceite" && starts !== null && starts <= now;
    const canCancel = (item.status === "aguardando_aceite" || item.status === "confirmado") && starts !== null && starts > now;
    const startedWithoutCancellation = item.status === "confirmado" && starts !== null && starts <= now;
    const cancelledEvent = item.events.find((event) => event.type === "cancelado_pelo_contratante" || event.type === "cancelado_pelo_profissional");
    const status = item.status === "cancelado_antes_inicio" ? "Cancelado antes do início" : item.status === "confirmado" ? "Confirmado pelos dois lados" : acceptanceExpired ? "Aceite não concluído antes do início" : "Aguardando aceite do profissional";
    const actionLabel = (type: string) => {
      if (type === "selecionado_pelo_contratante") return "Contratante selecionou a candidatura";
      if (type === "aceito_pelo_profissional") return "Profissional aceitou o combinado";
      if (type === "cancelado_pelo_contratante") return "Contratante cancelou antes do início";
      return "Profissional cancelou antes do início";
    };
    const nextStep = commitmentNextStep(item, now);
    const reportStatus = reportStatuses.get(item.id) ?? null;
    const lateCancel = cancelledEvent ? isLateCancellation(item, cancelledEvent.createdAt) : false;
    return <article className={styles.card} key={item.id}>
      <div className={styles.cardTop}>
        <span className={styles.badge}>{status}</span>
        <span>{item.type === "diaria" ? "Diária" : "Vaga fixa · primeiro período"}</span>
      </div>
      <h2>{item.functionName}</h2>
      {nextStep && <p className={styles.nextStep}>{nextStep}</p>}
      {reportStatus && reportStatus !== "aguardando_turno" && <p className={styles.nextStep}>
        <Link href={`/compromissos/${item.id}/relato`}>{reportStatus === "pendente" ? "Como foi o turno? Relatar agora" : `${reportStatusLabel[reportStatus]} · ver relato`}</Link>
      </p>}
      <p className={styles.business}>{item.side === "trabalhador" ? item.establishmentName : item.workerDisplayName}</p>
      <div className={styles.details}>
        <span>{formatDate(item.workDate)}</span>
        <span>{item.startsAt.slice(0, 5)} às {item.endsAt.slice(0, 5)}{item.endsNextDay ? " (dia seguinte)" : ""}</span>
        <span>{item.workplaceLabel}</span>
        <span>{formatAmount(item.amountCents)}{item.type === "diaria" ? " por diária" : " pelo primeiro período"}</span>
      </div>
      <section className={styles.commitmentHistory} aria-label="Histórico do compromisso">
        <h3>Histórico</h3>
        <ol>
          {item.events.map((event) => <li key={`${event.type}-${event.createdAt.toISOString()}`}>
            <strong>{actionLabel(event.type)}</strong>
            <span>{formatTimestamp(event.createdAt)}</span>
          </li>)}
        </ol>
      </section>
      <section className={styles.conversationBox} aria-label="Conversa vinculada à candidatura">
        <h3>Conversa da candidatura</h3>
        <p>Este compromisso e seu aceite são registros separados; não autorizam uma conversa automaticamente.</p>
        {item.conversationId ? <>
          <p>{item.conversationStatus === "solicitada"
            ? item.conversationRequestedByUserId === viewerId ? "Aguardando resposta da outra parte." : "Responda à solicitação de conversa."
            : item.conversationStatus === "aceita" ? "Conversa aceita. Mensagens internas disponíveis."
            : item.conversationStatus === "recusada" ? "A solicitação foi recusada."
            : "A conversa foi encerrada."}</p>
          <Link className={styles.secondary} href={`/conversas/${item.conversationId}`}>{item.conversationStatus === "solicitada" && item.conversationRequestedByUserId !== viewerId ? "Responder à solicitação" : item.conversationStatus === "aceita" ? "Abrir mensagens" : "Ver histórico"}</Link>
        </> : <form action={requestConversationAction}>
          <input type="hidden" name="interestId" value={item.interestId} />
          <input type="hidden" name="returnTo" value="/compromissos" />
          <button className={styles.secondary} type="submit">Solicitar conversa</button>
          <p className={styles.mutedNote}>O envio depende do aceite explícito da outra parte.</p>
        </form>}
      </section>
      {item.status === "confirmado" && <PhoneConsentPanel
        viewerId={viewerId}
        context={{ kind: "commitment", id: item.id }}
        phoneStatus={query.phoneStatus}
        phoneContext={query.phoneContext}
      />}
      <footer className={styles.cardFooter}>
        <span className={styles.payment}>{item.status === "confirmado" ? "Confirmação bilateral registrada" : item.status === "cancelado_antes_inicio" ? "Histórico preservado" : "Aguardando a resposta do profissional"}</span>
        {canAccept && <form action={acceptCommitmentAction}>
          <input type="hidden" name="commitmentId" value={item.id} />
          <button className={styles.primary} type="submit">Aceitar o combinado</button>
          <p className={styles.mutedNote}>Ao aceitar, você confirma as condições mostradas acima.</p>
        </form>}
        {canCancel && <form action={cancelCommitmentAction}>
          <input type="hidden" name="commitmentId" value={item.id} />
          <p className={styles.mutedNote}>O cancelamento fica registrado e não reabre a vaga. A menos de 12 horas do início, conta como “avisou que não iria” no histórico de quem cancelou.</p>
          <button className={styles.cancelAction} type="submit">Cancelar antes do início</button>
        </form>}
        {acceptanceExpired && <p className={styles.status} role="status">O horário de início passou sem confirmação bilateral. Esta proposta não pode mais ser aceita.</p>}
        {item.status === "cancelado_antes_inicio" && <p className={styles.status} role="status">{cancelledEvent ? `${cancelledEvent.actor === "contratante" ? "O contratante" : "O profissional"} registrou o cancelamento antes do início.` : "Cancelamento antes do início registrado."} {lateCancel ? "Foi a menos de 12 horas do início: conta como aviso de ausência para quem cancelou." : "Com 12 horas ou mais de antecedência, não entra no histórico."}</p>}
        {startedWithoutCancellation && <p className={styles.status} role="status">O período já começou; não é possível cancelar. Duas horas depois do fim, os dois lados relatam como foi o turno.</p>}
      </footer>
    </article>;
  };

  return <section className={styles.page}>
    <Link className={styles.back} href="/conta">← Voltar à minha conta</Link>
    <header className={styles.intro}>
      <p className={styles.eyebrow}>Trabalho combinado</p>
      <h1>Compromissos</h1>
      <p>O que precisa de ação aparece primeiro. Confirme só quando data, horário, função, local e pagamento estiverem corretos.</p>
    </header>
    {query.selecionado === "1" && <p className={styles.status} role="status">A vaga foi fechada e a proposta enviada à pessoa selecionada. O compromisso só fica confirmado após o aceite dela.</p>}
    {query.aceito === "1" && <p className={styles.status} role="status">Aceite registrado. O compromisso está confirmado pelos dois lados.</p>}
    {query.cancelado === "1" && <p className={styles.status} role="status">Cancelamento antes do início registrado. A outra pessoa verá o estado e o histórico atualizados. A vaga não foi reaberta. A menos de 12 horas do início, conta como aviso de ausência para quem cancelou.</p>}
    {query.conversa === "1" && <p className={styles.status} role="status">Solicitação de conversa registrada. A outra parte precisa aceitar antes que ela fique ativa.</p>}
    {query.erro === "conversa" && <p className={styles.formError} role="alert">Não foi possível solicitar ou alterar a conversa. Confira se você participa desta candidatura e atualize a página.</p>}
    {query.erro === "aceite" && <p className={styles.formError} role="alert">Não foi possível confirmar. A proposta pode ter mudado ou o horário do trabalho pode ter começado. Atualize a página e confira o estado atual.</p>}
    {query.erro === "cancelamento" && <p className={styles.formError} role="alert">Não foi possível cancelar. O compromisso pode ter mudado, o início pode ter passado ou esta conta pode não participar dele. Atualize a página e confira o estado atual.</p>}
    {items.length ? <>
      {([["acao", "Precisa de ação"], ["confirmados", "Confirmados"], ["historico", "Histórico"]] as const).map(([key, title]) => groups[key].length > 0 && <section key={key} aria-labelledby={`grupo-${key}`}>
        <h2 className={styles.groupTitle} id={`grupo-${key}`}>{title} <span>{groups[key].length}</span></h2>
        <div className={styles.grid}>{groups[key].map(renderCard)}</div>
      </section>)}
    </> : <div className={styles.empty}><h2>Você ainda não tem compromissos</h2><p>Quando um contratante selecionar uma candidatura, os termos e o aceite bilateral aparecerão aqui.</p><Link className={styles.primary} href={profile.worker ? "/vagas/interesses" : "/vagas/minhas"}>{profile.worker ? "Ver minhas candidaturas" : "Ver minhas publicações"}</Link></div>}
  </section>;
}
