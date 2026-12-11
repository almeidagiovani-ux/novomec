import { publicListingMetadata } from "@/app/_lib/seo-metadata";
import Link from "next/link";
import { auth } from "@/auth";
import { countOpenVacancies, getActiveVacancyFunctions, listOpenVacancies, type VacancyFilters } from "@/server/vacancies";
import { readProfileForUser } from "@/server/profile";
import { closeVacancyAction } from "./actions";
import styles from "./vacancies.module.css";

export const metadata = publicListingMetadata;

type Query = { type?: string; function?: string; q?: string; city?: string; neighborhood?: string; date?: string; page?: string; publicada?: string; cancelada?: string };
const PAGE_SIZE = 12;

function formatAmount(cents: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "full" })
    .format(new Date(`${value}T12:00:00-03:00`));
}

export default async function VacanciesPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const filters: VacancyFilters = {
    type: query.type,
    functionSlug: query.function,
    search: query.q,
    city: query.city,
    neighborhood: query.neighborhood,
    workDate: query.date,
  };
  const requestedPage = Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1);
  const [session, functions] = await Promise.all([auth(), getActiveVacancyFunctions()]);
  const ownProfile = session?.user?.id ? await readProfileForUser(session.user.id) : null;
  const canPublish = Boolean(ownProfile?.hirer);
  const canWork = Boolean(ownProfile?.worker);
  const total = await countOpenVacancies(filters);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requestedPage, pages);
  const items = await listOpenVacancies(filters, new Date(), { limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
  const names = new Map(functions.map((item) => [item.slug, item.name]));
  const hasFilters = Boolean(query.type || query.function || query.q || query.city || query.neighborhood || query.date);
  const pageHref = (nextPage: number) => {
    const params = new URLSearchParams();
    if (query.type) params.set("type", query.type);
    if (query.function) params.set("function", query.function);
    if (query.q) params.set("q", query.q);
    if (query.city) params.set("city", query.city);
    if (query.neighborhood) params.set("neighborhood", query.neighborhood);
    if (query.date) params.set("date", query.date);
    params.set("page", String(nextPage));
    return `/vagas?${params.toString()}`;
  };

  return <section className={styles.page}>
    <header className={styles.intro}>
      <p className={styles.eyebrow}>Limeira e região · publicação real</p>
      <h1>Diárias e vagas abertas</h1>
      <p>Veja oportunidades publicadas por estabelecimentos da região. Uma vaga sai desta lista no prazo informado ou quando o contratante a encerra.</p>
      <div className={styles.actions}>
        <Link className={styles.secondary} href="/vagas/mapa">Explorar no mapa <span aria-hidden="true">↗</span></Link>
        {canPublish && <Link className={styles.primary} href="/vagas/nova">Publicar uma vaga <span aria-hidden="true">→</span></Link>}
        {!session?.user?.id && <Link className={styles.primary} href="/entrar">Entre para publicar <span aria-hidden="true">→</span></Link>}
        {session?.user?.id && !canWork && !canPublish && <Link className={styles.primary} href="/conta/perfil">Configurar meu perfil <span aria-hidden="true">→</span></Link>}
        {canPublish && <Link className={styles.secondary} href="/vagas/minhas">Minhas publicações</Link>}
        {canWork && <Link className={styles.secondary} href="/vagas/interesses">Minhas candidaturas</Link>}
      </div>
    </header>

    {query.publicada && <p className={styles.status} role="status">Vaga publicada.</p>}
    {query.cancelada && <p className={styles.status} role="status">Vaga cancelada e retirada da lista aberta.</p>}

    <form className={styles.filter} method="get" action="/vagas">
      <label>Tipo<select name="type" defaultValue={query.type ?? ""}><option value="">Todas</option><option value="diaria">Diária</option><option value="fixa">Vaga fixa</option></select></label>
      <label>Função<select name="function" defaultValue={query.function ?? ""}><option value="">Todas as funções</option>{functions.map((item) => <option value={item.slug} key={item.slug}>{item.name}</option>)}</select></label>
      <label>Cidade<input type="search" name="city" maxLength={80} defaultValue={query.city ?? ""} placeholder="Ex.: Limeira" /></label>
      <label>Bairro<input type="search" name="neighborhood" maxLength={80} defaultValue={query.neighborhood ?? ""} placeholder="Ex.: Centro" /></label>
      <label>Data do trabalho<input type="date" name="date" defaultValue={/^\d{4}-\d{2}-\d{2}$/.test(query.date ?? "") ? query.date : ""} /></label>
      <label>Busca livre<input type="search" name="q" defaultValue={query.q ?? ""} placeholder="Título ou estabelecimento" /></label>
      <button type="submit">Filtrar</button>
    </form>

    <div className={styles.toolbar}><h2>{total} {total === 1 ? "vaga aberta" : "vagas abertas"}</h2>{pages > 1 && <span>Página {page} de {pages}</span>}</div>
    {items.length ? <div className={styles.grid}>
      {items.map((item) => <article className={styles.card} key={item.id}>
        <div className={styles.cardTop}><span className={styles.badge}>{item.type === "diaria" ? "Diária" : "Vaga fixa"}</span><span>{names.get(item.functionSlug) ?? item.functionName}</span>{item.demo && <span className={styles.demoBadge}>Demonstração fictícia</span>}</div>
        <h2><Link className={styles.detailLink} href={`/vagas/${item.id}`}>{item.title}</Link></h2>
        <p className={styles.business}>{item.establishmentName}</p>
        <div className={styles.details}>
          <span>{item.neighborhood} · {item.city}</span>
          <span>{formatDate(item.workDate)}</span>
          <span>{item.startsAt.slice(0, 5)}–{item.endsAt.slice(0, 5)}{item.endsNextDay ? " (+1 dia)" : ""}</span>
        </div>
        <p className={styles.description}>{item.description}</p>
        {item.workplaceAddress && <p className={styles.address}><strong>Local de trabalho compartilhado</strong>{item.workplaceAddress}</p>}
        {!item.workplaceAddress && <p className={styles.address}>Localização aproximada: {item.neighborhood} · {item.city}</p>}
        <footer className={styles.cardFooter}>
          <span className={styles.payment}>{formatAmount(item.amountCents)}{item.type === "diaria" ? " por diária" : " por período"}</span>
          {item.ownerUserId === session?.user?.id && <form action={closeVacancyAction}><input type="hidden" name="vacancyId" value={item.id} /><button className={styles.close} type="submit">Encerrar vaga</button></form>}
          <Link className={styles.secondary} href={`/vagas/${item.id}`}>Ver detalhes</Link>
        </footer>
      </article>)}
    </div> : <div className={styles.empty}>
      <h2>{hasFilters ? "Nenhuma vaga aberta com esses filtros" : "Ainda não há vagas abertas"}</h2>
      <p>As vagas publicadas aparecem aqui enquanto o prazo estiver ativo. Não exibimos exemplos fictícios como oportunidades reais.</p>
      {hasFilters && <Link className={styles.secondary} href="/vagas">Limpar filtros</Link>}
      {canPublish && <Link className={styles.secondary} href="/vagas/nova">Publicar a primeira vaga</Link>}
    </div>}
    {pages > 1 && <nav className={styles.pagination} aria-label="Paginação das vagas">
      {page > 1 ? <Link className={styles.secondary} href={pageHref(page - 1)}>← Anterior</Link> : <span aria-hidden="true" />}
      <span aria-current="page">Página {page} de {pages}</span>
      {page < pages ? <Link className={styles.secondary} href={pageHref(page + 1)}>Próxima →</Link> : <span aria-hidden="true" />}
    </nav>}
  </section>;
}
