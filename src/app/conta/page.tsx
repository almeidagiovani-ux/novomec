import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { accountModeOf } from "@/domain/app-nav";
import { badgeText, dateChip, shiftLabel } from "@/domain/app-shell";
import { decideNextAction } from "@/domain/next-action";
import { buildWorkerHeadline } from "@/domain/profile-rules";
import { readPixConfig } from "@/domain/pix";
import { readHomeSummary } from "@/server/home-summary";
import { countUnreadNotifications } from "@/server/internal-notifications";
import { readProfileForUser } from "@/server/profile";
import { listOpenVacancies } from "@/server/vacancies";
import { Icon, type IconName } from "../_components/icons";
import { Avatar, Chip, ListRow, SectionTitle } from "../_components/ui/ui";
import { VacancyCard } from "../_components/vacancy-card";
import styles from "./home.module.css";

const moneyFormat = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** Rótulo curto do cartão escuro, conforme a próxima ação decidida no domínio. */
const kindLabel: Record<string, string> = {
  "worker-selected": "Selecionado",
  "worker-waiting": "Aguardando retorno",
  "worker-start": "Comece por aqui",
  "hirer-review": "Candidaturas",
  "hirer-waiting": "Aguardando aceite",
  "hirer-start": "Comece por aqui",
  "hirer-idle": "Tudo em dia",
  "report-pending": "Relato do turno",
};

type Shortcut = { href: string; label: string; icon: IconName };
const workerShortcuts: Shortcut[] = [
  { href: "/vagas", label: "Buscar", icon: "search" },
  { href: "/vagas/interesses", label: "Interesses", icon: "heart" },
  { href: "/compromissos", label: "Agenda", icon: "calendar" },
  { href: "/conta/perfil#horarios", label: "Horários", icon: "clock" },
];
const hirerShortcuts: Shortcut[] = [
  { href: "/vagas/nova", label: "Publicar", icon: "publish" },
  { href: "/vagas/minhas", label: "Minhas vagas", icon: "list" },
  { href: "/profissionais", label: "Profissionais", icon: "worker" },
  { href: "/compromissos", label: "Agenda", icon: "calendar" },
];

export default async function Account({ searchParams }: { searchParams: Promise<{ salvo?: string }> }) {
  const session = await auth();
  if (!session?.user?.id) redirect("/entrar");
  const userId = session.user.id;
  const data = await readProfileForUser(userId);
  if (!data || (data.demo && (process.env.NODE_ENV !== "development" || process.env.DEMO_MODE !== "true"))) redirect("/entrar");
  if (data.missing.length) redirect("/conta/perfil");
  const mode = accountModeOf(data);
  if (!mode) redirect("/conta/perfil");
  const { salvo } = await searchParams;
  const now = new Date();
  const city = data.profile?.city ?? "Limeira";
  const [summary, unread, nearby] = await Promise.all([
    readHomeSummary(userId, mode, now),
    countUnreadNotifications(userId),
    mode === "trabalhar" ? listOpenVacancies({ city }, now, { limit: 4 }).catch(() => null) : Promise.resolve([]),
  ]);
  const next = decideNextAction(summary.input);
  const displayName = data.profile?.displayName ?? null;
  const firstName = displayName?.split(" ")[0];
  const place = [data.profile?.neighborhood, data.profile?.city].filter(Boolean).join(", ");
  const unreadText = badgeText(unread);
  const headline = mode === "trabalhar" ? buildWorkerHeadline({
    functions: data.functions.filter((item) => item.selected).map((item) => ({ name: item.name, level: item.level, active: item.selected })),
    availabilityWindows: data.availabilityWindows.map((window) => ({
      weekday: window.weekday, startTime: window.startsAt, endTime: window.endsAt, endsNextDay: window.endsNextDay,
    })),
    neighborhood: data.profile?.neighborhood ?? "",
  }) : null;
  // Só detalha o turno quando a próxima ação escolhida é sobre ele (aceite pendente).
  const pending = next.kind === "worker-selected" || next.kind === "hirer-waiting" ? summary.pending : null;
  const pendingChip = pending ? dateChip(pending.workDate, now) : null;
  const shortcuts = mode === "trabalhar" ? workerShortcuts : hirerShortcuts;

  return <div className={styles.home}>
    <header className={styles.greeting}>
      <Avatar name={displayName} size="lg" />
      <div className={styles.greetingText}>
        <h1>{firstName ? `Olá, ${firstName}` : "Olá"}</h1>
        <p>
          <Icon name={mode === "trabalhar" ? "worker" : "store"} size={16} />
          {mode === "trabalhar" ? "Trabalhar" : "Contratar"}
          {place && <><span aria-hidden="true">·</span><Icon name="pin" size={16} />{place}</>}
        </p>
      </div>
      <Link className={styles.bell} href="/avisos" aria-label={unreadText ? `Avisos: ${unreadText} não ${unread === 1 ? "lido" : "lidos"}` : "Avisos"}>
        <Icon name="bell" size={22} />
        {unreadText && <span aria-hidden="true">{unreadText}</span>}
      </Link>
    </header>

    {data.demo && <p className={styles.notice}><Icon name="shield" size={16} />Demonstração local com contas fictícias.</p>}
    {salvo && <p className={styles.saved} role="status"><Icon name="check" size={16} />Perfil salvo.</p>}

    <div className={styles.columns}>
      <div className={styles.main}>
        <section className={styles.next} aria-labelledby="next-title" data-kind={next.kind}>
          <p className={styles.kind}><Icon name={next.kind.endsWith("selected") || next.kind.endsWith("review") ? "check" : "arrow"} size={15} />{kindLabel[next.kind] ?? "Próximo passo"}</p>
          <h2 id="next-title">{next.title}</h2>
          {pending ? <dl className={styles.nextFacts}>
            <div><dt>Função</dt><dd>{pending.functionName}</dd></div>
            <div><dt>Local</dt><dd><Icon name="pin" size={15} />{pending.workplaceLabel}</dd></div>
            <div><dt>Quando</dt><dd><Icon name="clock" size={15} />{shiftLabel(pending)}</dd></div>
            <div><dt>Valor</dt><dd className={styles.nextAmount}>{moneyFormat.format(pending.amountCents / 100)}</dd></div>
          </dl> : <p className={styles.nextCopy}>{next.description}</p>}
          {pendingChip && <p className={styles.deadline}><Icon name="calendar" size={15} />{pendingChip.label}</p>}
          <div className={styles.nextActions}>
            <Link className={styles.primary} href={next.primary.href}>{next.kind === "worker-selected" ? "Revisar e confirmar" : next.primary.label}<Icon name="arrow" size={18} /></Link>
            {next.secondary && <Link className={styles.secondary} href={next.secondary.href}>{next.secondary.label}</Link>}
          </div>
        </section>

        <nav className={styles.shortcuts} aria-label="Atalhos">
          {shortcuts.map((item) => <Link key={item.href} href={item.href}><span aria-hidden="true"><Icon name={item.icon} size={22} /></span>{item.label}</Link>)}
        </nav>

        {summary.upcoming.length > 0 && <section className={styles.block} aria-labelledby="upcoming-title">
          <SectionTitle id="upcoming-title" icon="calendar" action={<Link href="/compromissos">Ver agenda</Link>}>Próximos turnos confirmados</SectionTitle>
          <ul className={styles.rows}>
            {summary.upcoming.map((item) => {
              const chip = dateChip(item.workDate, now);
              return <li key={item.id}>
                <span className={styles.rowTitle}>{item.functionName}</span>
                <span className={styles.rowMeta}><Chip icon="check" tone="success">Confirmado</Chip><Chip tone={chip.tone === "today" ? "success" : "accent"}>{chip.label}</Chip>{shiftLabel(item)} · {item.workplaceLabel}</span>
                <span className={styles.amount}>{moneyFormat.format(item.amountCents / 100)}</span>
              </li>;
            })}
          </ul>
        </section>}

        {headline && <p className={styles.headline}><Icon name="sliders" size={16} />{headline} <Link href="/conta/perfil">Ajustar</Link></p>}
      </div>

      <div className={styles.side}>
        {mode === "trabalhar" && <section className={styles.block} aria-labelledby="nearby-title">
          <SectionTitle id="nearby-title" icon="pin" action={<Link href={`/vagas?city=${encodeURIComponent(city)}`}>Ver todas</Link>}>Perto de você</SectionTitle>
          {nearby === null ? <p className={styles.empty} role="alert">Não conseguimos carregar as vagas agora. <Link href="/vagas">Tentar na lista</Link></p>
            : nearby.length ? <div className={styles.cards}>{nearby.map((item) => <VacancyCard key={item.id} item={item} now={now} />)}</div>
              : <p className={styles.empty}>Ainda não há vagas abertas em {city}. <Link href="/vagas">Ver todas as vagas</Link></p>}
        </section>}

        {mode === "trabalhar" && summary.recentInterests.length > 0 && <section className={styles.block} aria-labelledby="interests-title">
          <SectionTitle id="interests-title" icon="heart" action={<Link href="/vagas/interesses">Ver todos</Link>}>Seus interesses</SectionTitle>
          <ul className={styles.rows}>
            {summary.recentInterests.map((item) => <li key={item.id}>
              <Link className={styles.rowTitle} href={`/vagas/${item.vacancyId}`}>{item.functionName}</Link>
              <span className={styles.rowMeta}><Chip tone="primary">Aguardando retorno</Chip>{dateChip(item.workDate, now).label} · {shiftLabel(item)}</span>
            </li>)}
          </ul>
        </section>}

        {mode === "contratar" && <section className={styles.block} aria-labelledby="open-title">
          <SectionTitle id="open-title" icon="list" action={<Link href="/vagas/minhas">Minhas vagas</Link>}>Vagas abertas</SectionTitle>
          {summary.openVacancies.length ? <div className={styles.cards}>
            {summary.openVacancies.map((item) => <VacancyCard key={item.id} item={item} now={now} href={`/vagas/minhas/${item.id}/candidaturas`} />)}
          </div> : <p className={styles.empty}>Nenhuma vaga aberta agora. <Link href="/vagas/nova">Publicar uma vaga</Link></p>}
          {data.establishment && <p className={styles.headline}><Icon name="store" size={16} />{data.establishment.name} · {data.establishment.city}</p>}
        </section>}
      </div>
    </div>
    {readPixConfig(process.env) && <div className={styles.support}>
      <ListRow icon="heart" title="Apoiar via Pix" subtitle="Contribuição voluntária para a Freela Limeira" href="/apoie?voltar=inicio" />
    </div>}
  </div>;
}
