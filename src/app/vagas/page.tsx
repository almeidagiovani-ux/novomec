import { publicListingMetadata } from "@/app/_lib/seo-metadata";
import Link from "next/link";
import { auth } from "@/auth";
import { activeFilterChips, normalizeVacancyQuery, panelFilterCount, vacancyListHref } from "@/domain/discovery";
import { countOpenVacancies, getActiveVacancyFunctions, listOpenVacancies, type VacancyFilters } from "@/server/vacancies";
import { readProfileForUser } from "@/server/profile";
import { closeVacancyAction } from "./actions";
import styles from "./vacancies.module.css";
import discovery from "./discovery.module.css";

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
  const normalized = normalizeVacancyQuery(query);
  const filters: VacancyFilters = {
    type: normalized.type,
    functionSlug: normalized.function,
    search: normalized.q,
    city: normalized.city,
    neighborhood: normalized.neighborhood,
    workDate: normalized.date,
  };
  const requestedPage = Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1);
  const session = await auth();
  const ownProfile = session?.user?.id ? await readProfileForUser(session.user.id) : null;
  const canPublish = Boolean(ownProfile?.hirer);
  const canWork = Boolean(ownProfile?.worker);

  // Erro não vira vazio: se a leitura falhar, mostramos o erro e mantemos os filtros.
  let loaded: { functions: Awaited<ReturnType<typeof getActiveVacancyFunctions>>; total: number; page: number; pages: number; items: Awaited<ReturnType<typeof listOpenVacancies>> } | null = null;
  try {
    const [functions, total] = await Promise.all([getActiveVacancyFunctions(), countOpenVacancies(filters)]);
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const page = Math.min(requestedPage, pages);
    const items = await listOpenVacancies(filters, new Date(), { limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
    loaded = { functions, total, page, pages, items };
  } catch {
    loaded = null;
  }
  const functions = loaded?.functions ?? [];
  const names = new Map(functions.map((item) => [item.slug, item.name]));
  const chips = activeFilterChips(query, names);
  const panelCount = panelFilterCount(query);
  const currentHref = vacancyListHref(normalized, loaded?.page ?? requestedPage);

  return <section className={styles.page}>
    <header className={styles.intro}>
      <p className={styles.eyebrow}>Limeira e região · publicação real</p>
      <h1>Diárias e vagas abertas</h1>
      <p>Compare função, dia, horário e valor. Uma vaga sai desta lista no prazo informado ou quando o contratante a encerra.</p>
      <div className={styles.actions}>
        {canPublish && <Link className={styles.primary} href="/vagas/nova">Publicar uma vaga <span aria-hidden="true">→</span></Link>}
        {!session?.user?.id && <Link className={styles.secondary} href="/entrar">Entrar para publicar</Link>}
        {session?.user?.id && !canWork && !canPublish && <Link className={styles.primary} href="/conta/perfil">Configurar meu perfil <span aria-hidden="true">→</span></Link>}
        <Link className={styles.secondary} href="/vagas/mapa">Ver no mapa</Link>
      </div>
    </header>

    {query.publicada && <p className={styles.status} role="status">Vaga publicada.</p>}
    {query.cancelada && <p className={styles.status} role="status">Vaga cancelada e retirada da lista aberta.</p>}

    <form className={discovery.search} method="get" action="/vagas" role="search" aria-label="Buscar vagas">
      <div className={discovery.searchRow}>
        <label className={discovery.searchField}>Função ou palavra-chave
          <input type="search" name="q" maxLength={80} defaultValue={normalized.q ?? ""} placeholder="Ex.: auxiliar de cozinha" />
        </label>
        <button className={discovery.searchButton} type="submit">Buscar</button>
      </div>
      <details className={discovery.panel} open={panelCount > 0 || undefined}>
        <summary>Filtros{panelCount > 0 ? ` (${panelCount})` : ""}</summary>
        <div className={discovery.panelGrid}>
          <label>Função<select name="function" defaultValue={normalized.function ?? ""}><option value="">Todas as funções</option>{functions.map((item) => <option value={item.slug} key={item.slug}>{item.name}</option>)}</select></label>
          <label>Tipo<select name="type" defaultValue={normalized.type ?? ""}><option value="">Diária ou fixa</option><option value="diaria">Diária</option><option value="fixa">Vaga fixa</option></select></label>
          <label>Dia do trabalho<input type="date" name="date" defaultValue={normalized.date ?? ""} /></label>
          <label>Cidade<input type="search" name="city" maxLength={80} defaultValue={normalized.city ?? ""} placeholder="Ex.: Limeira" /></label>
          <label>Bairro<input type="search" name="neighborhood" maxLength={80} defaultValue={normalized.neighborhood ?? ""} placeholder="Ex.: Centro" /></label>
          <button className={discovery.applyButton} type="submit">Aplicar filtros</button>
        </div>
      </details>
    </form>

    {chips.length > 0 && <div className={discovery.chips} aria-label="Filtros ativos">
      <ul>
        {chips.map((chip) => <li key={chip.key}><Link className={discovery.chip} href={chip.removeHref} aria-label={`Remover filtro ${chip.label}`}>{chip.label}<span aria-hidden="true">×</span></Link></li>)}
      </ul>
      <Link className={discovery.clear} href="/vagas">Limpar filtros</Link>
    </div>}

    {!loaded ? <div className={styles.empty} role="alert">
      <h2>Não conseguimos carregar as vagas. Seus filtros foram mantidos.</h2>
      <p>Pode ser uma instabilidade momentânea.</p>
      <Link className={styles.primary} href={currentHref}>Tentar de novo</Link>
    </div> : <>
      <div className={styles.toolbar}><h2>{loaded.total} {loaded.total === 1 ? "vaga aberta" : "vagas abertas"}</h2>{loaded.pages > 1 && <span>Página {loaded.page} de {loaded.pages}</span>}</div>
      {loaded.items.length ? <div className={styles.grid}>
        {loaded.items.map((item) => <article className={styles.card} key={item.id}>
          <div className={styles.cardTop}><span className={styles.badge}>{item.type === "diaria" ? "Diária" : "Vaga fixa"}</span><span>{names.get(item.functionSlug) ?? item.functionName}</span>{item.demo && <span className={styles.demoBadge}>Demonstração fictícia</span>}</div>
          <h2><Link className={styles.detailLink} href={`/vagas/${item.id}`}>{item.title}</Link></h2>
          <p className={styles.business}>{item.establishmentName}</p>
          <dl className={discovery.facts}>
            <div><dt>Dia</dt><dd>{formatDate(item.workDate)}</dd></div>
            <div><dt>Horário</dt><dd>{item.startsAt.slice(0, 5)}–{item.endsAt.slice(0, 5)}{item.endsNextDay ? " (+1 dia)" : ""}</dd></div>
            <div><dt>Local</dt><dd>{item.neighborhood} · {item.city}</dd></div>
          </dl>
          <footer className={styles.cardFooter}>
            <span className={styles.payment}>{formatAmount(item.amountCents)}{item.type === "diaria" ? " por diária" : " por período"}</span>
            {item.ownerUserId === session?.user?.id && <form action={closeVacancyAction}><input type="hidden" name="vacancyId" value={item.id} /><button className={styles.close} type="submit">Encerrar vaga</button></form>}
            <Link className={styles.secondary} href={`/vagas/${item.id}`} aria-label={`Ver detalhes: ${item.title}`}>Ver detalhes</Link>
          </footer>
        </article>)}
      </div> : <div className={styles.empty}>
        <h2>{chips.length ? "Ainda não há vagas abertas com essa combinação." : "Ainda não há vagas abertas."}</h2>
        <p>{chips.length ? "Remova um filtro acima ou limpe todos para ver outras vagas." : "As vagas publicadas aparecem aqui enquanto o prazo estiver ativo. Não mostramos exemplos fictícios como oportunidades reais."}</p>
        <div className={styles.actions}>
          {chips.length > 0 && <Link className={styles.secondary} href="/vagas">Limpar filtros</Link>}
          {canPublish && <Link className={styles.secondary} href="/vagas/nova">Publicar uma vaga</Link>}
        </div>
      </div>}
      {loaded.pages > 1 && <nav className={styles.pagination} aria-label="Paginação das vagas">
        {loaded.page > 1 ? <Link className={styles.secondary} href={vacancyListHref(normalized, loaded.page - 1)}>← Anterior</Link> : <span aria-hidden="true" />}
        <span aria-current="page">Página {loaded.page} de {loaded.pages}</span>
        {loaded.page < loaded.pages ? <Link className={styles.secondary} href={vacancyListHref(normalized, loaded.page + 1)}>Próxima →</Link> : <span aria-hidden="true" />}
      </nav>}
    </>}
  </section>;
}
