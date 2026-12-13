import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { privatePageMetadata } from "@/app/_lib/seo-metadata";
import { Chip } from "@/app/_components/ui/ui";
import { Icon } from "@/app/_components/icons";
import { auth } from "@/auth";
import { saoPauloDate } from "@/domain/app-shell";
import {
  asAgreedOptions, attendanceOptions, paymentOptions, punctualityOptions, reportStatusLabel, yesNoOptions,
} from "@/domain/trust";
import { getReportContext } from "@/server/trust";
import { answerPaymentAction, contestReportAction, submitReportAction } from "./actions";
import styles from "./relato.module.css";

export const metadata = privatePageMetadata;

const dateTime = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const longDate = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "numeric", month: "long" });

function labelOf(options: { value: string; label: string }[], value: string | null) {
  return options.find((option) => option.value === value)?.label ?? "—";
}

const ERRORS: Record<string, string> = {
  form: "Não foi possível enviar. Confira o prazo do relato e tente de novo.",
  attendance: "Escolha se a pessoa compareceu.",
  punctuality: "Diga se a pessoa chegou no horário.",
  asAgreed: "Diga se o trabalho foi feito como combinado.",
  payment: "Diga se o pagamento saiu como combinado.",
  paymentDueDate: "Informe a data combinada para o pagamento, depois de hoje.",
  functionAsAnnounced: "Diga se a função foi a anunciada.",
  conditionsRespected: "Diga se as condições foram respeitadas.",
  privateComment: "O comentário privado tem no máximo 500 caracteres.",
  paymentAnswer: "O pagamento só pode ser respondido uma vez, a partir da data combinada.",
  reason: "A contestação precisa de 10 a 500 caracteres e só vale dentro do prazo.",
};

function Choice({ name, legend, options, hint }: { name: string; legend: string; options: { value: string; label: string }[]; hint?: string }) {
  return <fieldset className={styles.choice}>
    <legend>{legend}</legend>
    {hint && <p className={styles.hint}>{hint}</p>}
    <div className={styles.options}>
      {options.map((option) => <label key={option.value} className={styles.option}>
        <input type="radio" name={name} value={option.value} />
        <span>{option.label}</span>
      </label>)}
    </div>
  </fieldset>;
}

export default async function ReportPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ enviado?: string; pagamento?: string; contestado?: string; erro?: string }>;
}) {
  const [session, { id }, query] = await Promise.all([auth(), params, searchParams]);
  if (!session?.user?.id) redirect("/entrar");
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const context = await getReportContext(session.user.id, id);
  if (!context) notFound();
  const { commitment, side, phase, mine, theirs } = context;
  const aboutWorker = side === "contratante";
  const errors = (query.erro ?? "").split(",").filter((key) => key in ERRORS);
  const statusLabel = context.status ? reportStatusLabel[context.status] : null;

  return <section className={styles.page}>
    <Link className={styles.back} href="/compromissos"><Icon name="arrow" size={16} /> Agenda</Link>
    <header className={styles.header}>
      <p className={styles.eyebrow}>Relato do turno</p>
      <h1>Como foi o turno?</h1>
      <div className={styles.shift}>
        <strong>{commitment.functionName} · {commitment.counterpartName}</strong>
        <span><Icon name="calendar" size={15} /> {longDate.format(new Date(`${commitment.workDate}T12:00:00-03:00`))}, {commitment.startsAt} às {commitment.endsAt}{commitment.endsNextDay ? " (dia seguinte)" : ""}</span>
        <span><Icon name="pin" size={15} /> {commitment.workplaceLabel}</span>
      </div>
      {statusLabel && <Chip icon="shield" tone={context.status === "pendente" ? "accent" : context.status === "revelado" ? "success" : "neutral"}>{statusLabel}</Chip>}
    </header>

    {query.enviado === "1" && <p className={styles.status} role="status">Relato enviado. {context.revealed ? "Os dois relatos já estão visíveis." : "O outro lado só vê o seu relato depois de enviar o dele, ou quando o prazo acabar."}</p>}
    {query.pagamento === "1" && <p className={styles.status} role="status">Resposta do pagamento registrada.</p>}
    {query.contestado === "1" && <p className={styles.status} role="status">Contestação registrada. O relato sai do cálculo até a decisão da moderação.</p>}
    {errors.map((key) => <p key={key} className={styles.error} role="alert">{ERRORS[key]}</p>)}

    {phase === "nao_elegivel" && <p className={styles.note}>Só compromissos confirmados pelos dois lados recebem relato.</p>}
    {phase === "aguardando" && context.window && <p className={styles.note}>O relato abre em {dateTime.format(context.window.opensAt)}, 2 horas depois do fim combinado.</p>}
    {phase === "encerrado" && !mine && <p className={styles.note}>O prazo de 7 dias para relatar este turno terminou.</p>}

    {phase === "aberto" && !mine && <form action={submitReportAction} className={styles.form}>
      <input type="hidden" name="commitmentId" value={commitment.id} />
      <p className={styles.lead}>Três perguntas, um toque em cada. {aboutWorker ? "Sobre o profissional" : "Sobre o contratante"}: {commitment.counterpartName}. O relato é cego: ninguém vê o do outro antes de enviar o seu. Depois de enviado, não pode ser alterado.</p>
      {aboutWorker ? <>
        <Choice name="attendance" legend="A pessoa compareceu?" options={attendanceOptions} />
        <div className={styles.ifPresent}>
          <Choice name="punctuality" legend="Chegou no horário?" options={punctualityOptions} />
          <Choice name="asAgreed" legend="O trabalho foi feito como combinado?" options={asAgreedOptions} />
        </div>
      </> : <>
        <Choice name="payment" legend="O pagamento saiu como combinado?" options={paymentOptions} />
        <label className={`${styles.field} ${styles.ifPending}`}>
          <span>Data combinada para o pagamento</span>
          <input type="date" name="paymentDueDate" min={saoPauloDate(new Date())} />
        </label>
        <Choice name="functionAsAnnounced" legend="A função foi a anunciada?" options={yesNoOptions} />
        <Choice name="conditionsRespected" legend="As condições combinadas foram respeitadas?" options={yesNoOptions} hint="Horário, local e intervalo, por exemplo." />
      </>}
      <label className={styles.field}>
        <span>Comentário privado (opcional)</span>
        <textarea name="privateComment" maxLength={500} rows={3} />
        <small>Não aparece para a outra parte. Só a moderação lê, e só se houver denúncia.</small>
      </label>
      <button className={styles.primary} type="submit"><Icon name="check" size={18} /> Enviar relato</button>
    </form>}

    {mine && <section className={styles.card} aria-labelledby="meu-relato">
      <h2 id="meu-relato">Seu relato</h2>
      <dl className={styles.answers}>
        {mine.side === "contratante" ? <>
          <div><dt>Compareceu</dt><dd>{labelOf(attendanceOptions, mine.attendance)}</dd></div>
          {mine.punctuality && <div><dt>Horário</dt><dd>{labelOf(punctualityOptions, mine.punctuality)}</dd></div>}
          {mine.asAgreed && <div><dt>Como combinado</dt><dd>{labelOf(asAgreedOptions, mine.asAgreed)}</dd></div>}
        </> : <>
          <div><dt>Pagamento</dt><dd>{labelOf(paymentOptions, mine.payment)}{mine.payment === "ainda_nao_venceu" && mine.paymentDueDate ? ` (vence em ${mine.paymentDueDate.split("-").reverse().join("/")})` : ""}</dd></div>
          <div><dt>Função anunciada</dt><dd>{labelOf(yesNoOptions, mine.functionAsAnnounced)}</dd></div>
          <div><dt>Condições respeitadas</dt><dd>{labelOf(yesNoOptions, mine.conditionsRespected)}</dd></div>
        </>}
      </dl>
      <p className={styles.meta}>Enviado em {dateTime.format(mine.submittedAt)}.{!context.revealed && context.revealedAt ? ` ${context.theirsSubmitted ? "" : `Se o outro lado não relatar, o seu aparece em ${dateTime.format(context.revealedAt)}.`}` : ""}</p>
      {context.canAnswerPayment && <form action={answerPaymentAction} className={styles.inline}>
        <input type="hidden" name="commitmentId" value={commitment.id} />
        <fieldset className={styles.choice}>
          <legend>O pagamento já venceu. Saiu como combinado?</legend>
          <div className={styles.options}>
            {yesNoOptions.map((option) => <label key={option.value} className={styles.option}><input type="radio" name="payment" value={option.value} required /><span>{option.label}</span></label>)}
          </div>
        </fieldset>
        <button className={styles.primary} type="submit">Responder</button>
      </form>}
      {context.contestOnMine && <p className={styles.meta}>{context.contestOnMine.status === "aberta" ? "A outra parte contestou este relato. Ele fica fora do cálculo até a decisão da moderação." : context.contestOnMine.status === "removido" ? "A moderação retirou este relato do cálculo de confiança." : "A moderação manteve este relato após analisar a contestação."}</p>}
    </section>}

    {mine && !context.revealed && <p className={styles.note}><Icon name="lock" size={16} /> {context.theirsSubmitted ? "O outro lado já relatou." : "O outro lado ainda não relatou."} Os relatos aparecem juntos quando os dois enviarem, ou quando o prazo acabar.</p>}

    {context.revealed && <section className={styles.card} aria-labelledby="relato-outro">
      <h2 id="relato-outro">Relato de {commitment.counterpartName}</h2>
      {theirs ? <dl className={styles.answers}>
        {theirs.side === "contratante" ? <>
          <div><dt>Compareceu</dt><dd>{labelOf(attendanceOptions, theirs.attendance)}</dd></div>
          {theirs.punctuality && <div><dt>Horário</dt><dd>{labelOf(punctualityOptions, theirs.punctuality)}</dd></div>}
          {theirs.asAgreed && <div><dt>Como combinado</dt><dd>{labelOf(asAgreedOptions, theirs.asAgreed)}</dd></div>}
        </> : <>
          <div><dt>Pagamento</dt><dd>{labelOf(paymentOptions, theirs.payment)}</dd></div>
          <div><dt>Função anunciada</dt><dd>{labelOf(yesNoOptions, theirs.functionAsAnnounced)}</dd></div>
          <div><dt>Condições respeitadas</dt><dd>{labelOf(yesNoOptions, theirs.conditionsRespected)}</dd></div>
        </>}
      </dl> : <p className={styles.meta}>{context.theirsRemoved ? "O relato foi retirado." : "Não enviou relato dentro do prazo."}</p>}
      {context.contestAboutMe && <p className={styles.meta}>Você contestou este relato em {dateTime.format(context.contestAboutMe.createdAt)}. {context.contestAboutMe.status === "aberta" ? "Ele está fora do cálculo até a decisão da moderação." : context.contestAboutMe.status === "removido" ? "A moderação retirou este relato do cálculo de confiança." : "A moderação manteve o relato."}</p>}
      {context.canContest && context.contestDeadline && <details className={styles.contest}>
        <summary>Contestar este relato</summary>
        <form action={contestReportAction}>
          <input type="hidden" name="commitmentId" value={commitment.id} />
          <label className={styles.field}>
            <span>O que aconteceu?</span>
            <textarea name="reason" minLength={10} maxLength={500} rows={4} required />
            <small>Você pode contestar até {dateTime.format(context.contestDeadline)}. Enquanto a moderação analisa, o relato não conta.</small>
          </label>
          <button className={styles.secondary} type="submit">Enviar contestação</button>
        </form>
      </details>}
      {theirs && <Link className={styles.secondary} href={`/denunciar?tipo=relato&id=${id}`}>Denunciar relato</Link>}
    </section>}
  </section>;
}
