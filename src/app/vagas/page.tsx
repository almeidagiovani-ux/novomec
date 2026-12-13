import { publicListingMetadata } from "@/app/_lib/seo-metadata";
import Link from "next/link";
import { auth } from "@/auth";
import { activeFilterChips, normalizeVacancyQuery, panelFilterCount, vacancyListHref } from "@/domain/discovery";
import { functionIconFor, saoPauloDate, toggleQueryHref } from "@/domain/app-shell";
import { CategoryIcon } from "@/app/_components/category-icon";
import { Icon } from "@/app/_components/icons";
import { ChipLink, SwitchLink } from "@/app/_components/ui/ui";
import { VacancyCard } from "@/app/_components/vacancy-card";
import { countOpenVacancies, getActiveVacancyFunctions, listOpenVacancies, type VacancyFilters } from "@/server/vacancies";
import { readProfileForUser } from "@/server/profile";
import { closeVacancyAction } from "./actions";
import styles from "./vacancies.module.css";
import discovery from "./discovery.module.css";

export const metadata = publicListingMetadata;

type Query = { type?: string; function?: string; q?: string; city?: string; neighborhood?: string; date?: string; page?: string; publicada?: string; cancelada?: string };
const PAGE_SIZE = 12;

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
  const now = new Date();
  const today = saoPauloDate(now);
  const quickQuery: Record<string, string | undefined> = {
    q: normalized.q, type: normalized.type, function: normalized.function, city: normalized.city, neighborhood: normalized.neighborhood, date: normalized.date,
  };
  const onlyLimeira = (normalized.city ?? "").toLocaleLowerCase("pt-BR") === "limeira";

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
        <label className={discovery.searchField}><span className="srOnly">Função ou palavra-chave</span>
          <Icon name="search" size={22} className={discovery.searchIcon} />
          <input type="search" name="q" maxLength={80} defaultValue={normalized.q ?? ""} placeholder="Ex.: auxiliar de cozinha" />
        </label>
        {normalized.type && <input type="hidden" name="type" value={normalized.type} />}
        {normalized.function && <input type="hidden" name="function" value={normalized.function} />}
        {normalized.city && <input type="hidden" name="city" value={normalized.city} />}
        {normalized.neighborhood && <input type="hidden" name="neighborhood" value={normalized.neighborhood} />}
        {normalized.date && <input type="hidden" name="date" value={normalized.date} />}
        <button className={discovery.searchButton} type="submit">Buscar</button>
      </div>
    </form>

    <div className={discovery.quick}>
      <nav className={discovery.quickChips} aria-label="Filtros rápidos">
        <ChipLink href={toggleQueryHref("/vagas", quickQuery, "date", today)} icon="calendar" pressed={normalized.date === today}>Hoje</ChipLink>
        <ChipLink href={toggleQueryHref("/vagas", quickQuery, "type", "diaria")} icon="clock" pressed={normalized.type === "diaria"}>Diária</ChipLink>
        <ChipLink href={toggleQueryHref("/vagas", quickQuery, "type", "fixa")} icon="work" pressed={normalized.type === "fixa"}>Vaga fixa</ChipLink>
        {functions.slice(0, 8).map((item) => <ChipLink key={item.slug} href={toggleQueryHref("/vagas", quickQuery, "function", item.slug)} pressed={normalized.function === item.slug}>
          <span className={discovery.chipIcon} aria-hidden="true"><CategoryIcon name={functionIconFor(item.slug)} /></span>{item.name}
        </ChipLink>)}
      </nav>
      <SwitchLink href={toggleQueryHref("/vagas", quickQuery, "city", "Limeira")} checked={onlyLimeira} label="Só em Limeira" icon="pin" />
    </div>

    <form className={discovery.filters} method="get" action="/vagas" aria-label="Mais filtros">
      {normalized.q && <input type="hidden" name="q" value={normalized.q} />}
      <details className={discovery.panel} open={panelCount > 0 || undefined}>
        <summary><Icon name="sliders" size={18} />Mais filtros{panelCount > 0 ? ` (${panelCount})` : ""}</summary>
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
        {loaded.items.map((item) => <VacancyCard key={item.id} item={{ ...item, functionName: names.get(item.functionSlug) ?? item.functionName }} now={now}
          footer={item.ownerUserId === session?.user?.id ? <form action={closeVacancyAction}><input type="hidden" name="vacancyId" value={item.id} /><button className={styles.close} type="submit">Encerrar vaga</button></form> : undefined} />)}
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
