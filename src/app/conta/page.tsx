import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { accountModeOf } from "@/domain/app-nav";
import { decideNextAction } from "@/domain/next-action";
import { buildWorkerHeadline } from "@/domain/profile-rules";
import { readHomeSummary } from "@/server/home-summary";
import { readProfileForUser } from "@/server/profile";
import { Icon } from "../_components/icons";
import styles from "./home.module.css";

const dateFormat = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "short" });
const moneyFormat = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

function formatDay(value: string) {
  return dateFormat.format(new Date(`${value}T12:00:00-03:00`));
}

function formatTime(value: string) {
  return value.slice(0, 5).replace(":00", "h").replace(":", "h");
}

export default async function Account({ searchParams }: { searchParams: Promise<{ salvo?: string }> }) {
  const session = await auth();
  if (!session?.user?.id) redirect("/entrar");
  const data = await readProfileForUser(session.user.id);
  if (!data || (data.demo && (process.env.NODE_ENV !== "development" || process.env.DEMO_MODE !== "true"))) redirect("/entrar");
  if (data.missing.length) redirect("/conta/perfil");
  const mode = accountModeOf(data);
  if (!mode) redirect("/conta/perfil");
  const { salvo } = await searchParams;
  const summary = await readHomeSummary(session.user.id, mode);
  const next = decideNextAction(summary.input);
  const name = data.profile?.displayName?.split(" ")[0];
  const workerFunctions = data.functions.filter((item) => item.selected).map((item) => ({ name: item.name, level: item.level, active: item.selected }));
  const headline = mode === "trabalhar" ? buildWorkerHeadline({
    functions: workerFunctions,
    availabilityWindows: data.availabilityWindows.map((window) => ({
      weekday: window.weekday,
      startTime: window.startsAt,
      endTime: window.endsAt,
      endsNextDay: window.endsNextDay,
    })),
    neighborhood: data.profile?.neighborhood ?? "",
  }) : null;

  return <div className={styles.home}>
    {data.demo && <p className="local">Demonstração local</p>}
    {salvo && <p className="success" role="status">Perfil salvo.</p>}

    <section className={styles.next} aria-labelledby="next-title" data-kind={next.kind}>
      <p className={styles.greeting}>{name ? `Olá, ${name}` : "Início"} · {mode === "trabalhar" ? "Trabalhar" : "Contratar"}</p>
      <h1 id="next-title">{next.title}</h1>
      <p className={styles.nextCopy}>{next.description}</p>
      <div className={styles.nextActions}>
        <Link className={styles.primary} href={next.primary.href}>{next.primary.label}<Icon name="arrow" size={18} /></Link>
        {next.secondary && <Link className={styles.secondary} href={next.secondary.href}>{next.secondary.label}</Link>}
      </div>
    </section>

    {summary.upcoming.length > 0 && <section className={styles.block} aria-labelledby="upcoming-title">
      <div className={styles.blockHeader}>
        <h2 id="upcoming-title">Próximos turnos confirmados</h2>
        <Link href="/compromissos">Ver compromissos</Link>
      </div>
      <ul className={styles.rows}>
        {summary.upcoming.map((item) => <li key={item.id}>
          <strong>{item.functionName}</strong>
          <span>{formatDay(item.workDate)} · {formatTime(item.startsAt)}–{formatTime(item.endsAt)}</span>
          <span>{item.workplaceLabel}</span>
          <span className={styles.amount}>{moneyFormat.format(item.amountCents / 100)}</span>
        </li>)}
      </ul>
    </section>}

    {mode === "trabalhar" && summary.recentInterests.length > 0 && <section className={styles.block} aria-labelledby="interests-title">
      <div className={styles.blockHeader}>
        <h2 id="interests-title">Seus interesses recentes</h2>
        <Link href="/vagas/interesses">Ver todos</Link>
      </div>
      <ul className={styles.rows}>
        {summary.recentInterests.map((item) => <li key={item.id}>
          <Link href={`/vagas/${item.vacancyId}`}><strong>{item.functionName}</strong></Link>
          <span>{formatDay(item.workDate)} · {formatTime(item.startsAt)}–{formatTime(item.endsAt)}</span>
          <span>{[item.neighborhood, item.city].filter(Boolean).join(", ")}</span>
          <span className={styles.status}>Aguardando retorno</span>
        </li>)}
      </ul>
    </section>}

    {mode === "contratar" && summary.openVacancies.length > 0 && <section className={styles.block} aria-labelledby="open-title">
      <div className={styles.blockHeader}>
        <h2 id="open-title">Vagas abertas</h2>
        <Link href="/vagas/minhas">Minhas vagas</Link>
      </div>
      <ul className={styles.rows}>
        {summary.openVacancies.map((item) => <li key={item.id}>
          <Link href={`/vagas/minhas/${item.id}/candidaturas`}><strong>{item.functionName}</strong></Link>
          <span>{formatDay(item.workDate)} · {formatTime(item.startsAt)}–{formatTime(item.endsAt)}</span>
          <span className={styles.amount}>{moneyFormat.format(item.amountCents / 100)}</span>
        </li>)}
      </ul>
      <p className={styles.hint}><Link href="/profissionais">Ver profissionais indicados</Link> para as funções das suas vagas.</p>
    </section>}

    <section className={styles.account} aria-labelledby="account-title">
      <h2 id="account-title">Sua conta</h2>
      <p>
        <strong>{data.profile?.displayName ?? "Sua conta"}</strong>
        {" · "}{mode === "trabalhar" ? "Trabalhar" : "Contratar"}
        {data.profile?.neighborhood ? ` · ${data.profile.neighborhood}, ${data.profile.city}` : ""}
      </p>
      {headline && <p className={styles.muted}>{headline}</p>}
      {mode === "contratar" && data.establishment && <p className={styles.muted}>Estabelecimento: {data.establishment.name} · {data.establishment.city}</p>}
      <div className={styles.accountLinks}>
        <Link href="/conta/perfil">Editar perfil</Link>
        <Link href="/avisos">Avisos</Link>
        {mode === "trabalhar" && <Link href="/conversas">Conversas</Link>}
        {mode === "contratar" && <Link href="/vagas/nova">Publicar vaga</Link>}
        <form action={async () => {
          "use server";
          await signOut({ redirectTo: "/entrar" });
        }}><button type="submit">Sair</button></form>
      </div>
    </section>
  </div>;
}
