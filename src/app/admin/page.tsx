import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { privatePageMetadata } from "@/app/_lib/seo-metadata";
import { auth } from "@/auth";
import { asAgreedOptions, attendanceOptions, paymentOptions, punctualityOptions, yesNoOptions } from "@/domain/trust";
import { listOpenAbuseReports, listOpenContests } from "@/server/moderation";
import { abuseKinds, abuseReasons, expectedAction, moderationActionLabel } from "@/domain/abuse";
import { resolveAbuseAction, resolveContestAction } from "./actions";
import styles from "./moderation.module.css";

export const metadata = { ...privatePageMetadata, title: "Moderação | Freela Limeira" };

const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short" });
const feedback = new Map([
  ["saved", "Decisão registrada e avisos gerados."],
  ["invalido", "Selecione uma decisão e informe um motivo entre 10 e 500 caracteres."],
  ["unavailable", "Este caso já foi decidido ou a ação não está disponível."],
  ["involved", "Quem está envolvido no caso não pode decidir."],
]);

type Facts = NonNullable<Awaited<ReturnType<typeof listOpenContests>>>[number]["contestedReport"];

function ReportFacts({ title, facts }: { title: string; facts: Facts | null }) {
  if (!facts) return <div><h4>{title}</h4><p>A outra parte não enviou relato.</p></div>;
  const entries = [
    ["Comparecimento", facts.attendance, attendanceOptions],
    ["Pontualidade", facts.punctuality, punctualityOptions],
    ["Trabalho como combinado", facts.asAgreed, asAgreedOptions],
    ["Pagamento como combinado", facts.payment, paymentOptions],
    ["Função conforme anunciado", facts.functionAsAnnounced, yesNoOptions],
    ["Condições respeitadas", facts.conditionsRespected, yesNoOptions],
  ] as const;
  return <div>
    <h4>{title}</h4>
    <dl>{entries.map(([label, value, options]) => {
      const answer = options.find((option) => option.value === value)?.label;
      return answer ? <div key={label}><dt>{label}</dt><dd>{answer}</dd></div> : null;
    })}</dl>
  </div>;
}

export default async function ModerationPage({ searchParams }: { searchParams: Promise<{ resultado?: string }> }) {
  const session = await auth();
  if (!session?.user?.id) redirect("/entrar");
  const [contests, abuses] = await Promise.all([listOpenContests(session.user.id), listOpenAbuseReports(session.user.id)]);
  if (!contests || !abuses) notFound();
  const { resultado } = await searchParams;
  const message = feedback.get(resultado ?? "");

  return <section className={styles.page}>
    <Link className={styles.back} href="/conta">Voltar para minha conta</Link>
    <header><h1>Moderação</h1><p>Analise denúncias e contestações de avaliações.</p></header>
    <nav aria-label="Filas de moderação"><a href="#contestado">Contestações</a>{" · "}<a href="#denuncias">Denúncias</a></nav>
    {message && <p className={styles.feedback} role={resultado === "saved" ? "status" : "alert"}>{message}</p>}
    <h2 id="contestado">Contestações abertas</h2>
    {contests.length ? <ol className={styles.list}>
      {contests.map((contest) => <li className={styles.card} key={contest.id}>
        <h3>{contest.functionName} · {date.format(new Date(`${contest.workDate}T12:00:00-03:00`))}</h3>
        <p>{contest.side === "contratante" ? "Faltou sem avisar" : "Não pagou"} · Contestada em {date.format(contest.createdAt)}</p>
        {contest.reason && <p className={styles.reason}>{contest.reason}</p>}
        {contest.involved ? <p>Outra pessoa da moderação deve decidir esta contestação.</p> :
          <>
            <div className={styles.facts}>
              <ReportFacts title="Relato contestado" facts={contest.contestedReport} />
              <ReportFacts title="Relato da outra parte" facts={contest.counterpartReport} />
            </div>
            <form action={resolveContestAction} className={styles.form}>
              <input type="hidden" name="contestId" value={contest.id} />
              <label>Decisão
                <select name="decision" required defaultValue="">
                  <option value="" disabled>Selecione</option>
                  <option value="mantido">Manter o relato</option>
                  <option value="removido">Retirar do cálculo de confiança</option>
                </select>
              </label>
              <label>Motivo da decisão
                <textarea name="reason" rows={3} minLength={10} maxLength={500} required />
              </label>
              <button type="submit">Registrar decisão</button>
            </form>
          </>}
      </li>)}
    </ol> : <p className={styles.card}>Nenhuma contestação aguarda decisão.</p>}
    <h2 id="denuncias">Denúncias abertas</h2>
    {abuses.length ? <ol className={styles.list}>
      {abuses.map((report) => <li className={styles.card} key={report.id}>
        <h3>{abuseKinds[report.kind]} · {abuseReasons[report.reason]}</h3>
        <p>Enviada em {date.format(report.createdAt)}</p>
        {report.details && <p className={styles.reason}>{report.details}</p>}
        {report.excerpt && <div><h4>Trecho anexado da conversa</h4><p className={styles.reason}>{report.excerpt}</p></div>}
        {report.involved ? <p>Outra pessoa da moderação deve decidir esta denúncia.</p> :
          <form className={styles.form} action={resolveAbuseAction}>
            <input type="hidden" name="reportId" value={report.id} />
            <label>Decisão<select name="decision" required defaultValue="">
              <option value="" disabled>Selecione</option>
              <option value="apply">{moderationActionLabel[expectedAction[report.kind]]}</option>
              <option value="dismiss">Descartar denúncia</option>
            </select></label>
            <label>Motivo da decisão<textarea name="reason" rows={3} minLength={10} maxLength={500} required /></label>
            <button type="submit">Registrar decisão</button>
          </form>}
      </li>)}
    </ol> : <p className={styles.card}>Nenhuma denúncia aguarda decisão.</p>}
  </section>;
}
