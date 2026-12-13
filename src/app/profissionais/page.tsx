import { privatePageMetadata } from "@/app/_lib/seo-metadata";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { readProfileForUser } from "@/server/profile";
import { getWorkerDiscoveryFunctions, getWorkerRecommendations } from "@/server/worker-discovery";
import { workerCountsLabel } from "@/domain/trust";
import styles from "./professionals.module.css";

export const metadata = privatePageMetadata;

type Query = { function?: string; city?: string; neighborhood?: string; date?: string; startsAt?: string; endsAt?: string; page?: string };

const levelNames: Record<string, string> = {
  iniciante: "Iniciante",
  intermediario: "Intermediário",
  experiente: "Experiente",
};
const weekdays = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

function availabilityLabel(windows: { weekday: number; startsAt: string; endsAt: string; endsNextDay: boolean }[]) {
  return windows.map((item) => `${weekdays[item.weekday]} · ${item.startsAt.slice(0, 5)}–${item.endsAt.slice(0, 5)}${item.endsNextDay ? " (+1 dia)" : ""}`).join(" · ");
}

export default async function ProfessionalsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [query, session] = await Promise.all([searchParams, auth()]);
  if (!session?.user?.id) redirect("/entrar");
  const requester = await readProfileForUser(session.user.id);
  if (!requester?.hirer) redirect("/conta/perfil");
  const functions = await getWorkerDiscoveryFunctions();

  const requestedPage = Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1);
  const result = await getWorkerRecommendations({
    functionSlug: query.function,
    city: query.city,
    neighborhood: query.neighborhood,
    date: query.date,
    startsAt: query.startsAt,
    endsAt: query.endsAt,
  }, session.user.id, requestedPage);
  const hasFilters = Boolean(query.function || query.city || query.neighborhood || query.date || query.startsAt || query.endsAt);
  const pageHref = (page: number) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (key !== "page" && value) params.set(key, value);
    }
    params.set("page", String(page));
    return `/profissionais?${params.toString()}`;
  };

  return <section className={styles.page}>
    <Link className={styles.back} href="/conta">← Voltar à conta</Link>
    {requester.demo && <p className={styles.demoNotice}>Demonstração local · pessoas e perfis exibidos são fictícios</p>}
    <header className={styles.intro}>
      <p className={styles.eyebrow}>Indicações por perfil e disponibilidade</p>
      <h1>Encontre profissionais da região</h1>
      <p>Filtre pelas funções, localização e horários informados no perfil. Cada indicação explica os sinais usados; a plataforma ainda não registra histórico de serviços confirmados.</p>
    </header>

    <form className={styles.filters} method="get" action="/profissionais">
      <label>Função<select name="function" defaultValue={query.function ?? ""}><option value="">Todas as funções</option>{functions.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>
      <label>Cidade<input type="search" name="city" maxLength={80} defaultValue={query.city ?? ""} placeholder="Ex.: Limeira" /></label>
      <label>Bairro<input type="search" name="neighborhood" maxLength={80} defaultValue={query.neighborhood ?? ""} placeholder="Ex.: Centro" /></label>
      <label>Data desejada<input type="date" name="date" defaultValue={/^\d{4}-\d{2}-\d{2}$/.test(query.date ?? "") ? query.date : ""} /></label>
      <label>A partir de<input type="time" name="startsAt" defaultValue={query.startsAt ?? ""} /></label>
      <label>Até<input type="time" name="endsAt" defaultValue={query.endsAt ?? ""} /></label>
      <button type="submit">Buscar profissionais</button>
    </form>
    {result.incompleteAvailabilityFilter && <p className={styles.filterNotice} role="status">Para filtrar disponibilidade, informe a data e os dois horários. O intervalo pode atravessar a meia-noite.</p>}
    <div className={styles.resultHead}>
      <h2>{result.total} {result.total === 1 ? "perfil compatível" : "perfis compatíveis"}</h2>
      {result.pages > 1 && <span>Página {result.page} de {result.pages}</span>}
    </div>

    {result.items.length ? <div className={styles.list}>
      {result.items.map((item) => <article className={styles.card} key={item.userId}>
        <div className={styles.cardHead}>
          <div className={styles.identity}>
            <span className={styles.initials} aria-hidden="true">{item.displayName.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toLocaleUpperCase("pt-BR")}</span>
            <div><p className={styles.cardEyebrow}>Perfil profissional{item.demo ? " · Demonstração" : ""}</p><h3>{item.displayName}</h3><p className={styles.location}>{item.neighborhood ? `${item.neighborhood} · ` : ""}{item.city}</p></div>
          </div>
          {item.reservedExposure && <span className={styles.reserved}>Posição reservada</span>}
        </div>
        <div className={styles.roles} aria-label="Funções e níveis informados">
          {item.functions.map((role) => <span className={styles.role} key={role.slug}><strong>{role.name}</strong><span>{levelNames[role.level] ?? role.level}</span></span>)}
        </div>
        <p className={styles.availability}><strong>Disponibilidade recorrente</strong><span>{availabilityLabel(item.windows)}</span></p>
        <div className={styles.explanations}>
          <strong>Sinais desta indicação</strong>
          <ul>{item.reasons.length ? item.reasons.map((reason) => <li key={reason}>{reason}</li>) : <li>Funções e horários foram informados no perfil; ajuste os filtros para comparar uma necessidade específica.</li>}</ul>
        </div>
        <p className={styles.reputation}>{item.trustCounts ? workerCountsLabel(item.trustCounts) : "Sem histórico"}</p>
        {!item.demo && <Link className={styles.pageLink} href={`/denunciar?tipo=perfil&id=${encodeURIComponent(item.userId)}`}>Denunciar perfil</Link>}
      </article>)}
    </div> : <div className={styles.empty}>
      <h2>{hasFilters ? "Nenhum perfil corresponde a esses filtros" : "Ainda não há perfis compatíveis para mostrar"}</h2>
      <p>Confira a função, o bairro, a cidade e a disponibilidade informados. Endereços residenciais, telefone e e-mail não aparecem nesta busca.</p>
      {hasFilters && <Link className={styles.reset} href="/profissionais">Limpar filtros</Link>}
    </div>}

    {result.pages > 1 && <nav className={styles.pagination} aria-label="Paginação dos profissionais">
      {result.page > 1 ? <Link className={styles.pageLink} href={pageHref(result.page - 1)}>← Anterior</Link> : <span aria-hidden="true" />}
      <span aria-current="page">Página {result.page} de {result.pages}</span>
      {result.page < result.pages ? <Link className={styles.pageLink} href={pageHref(result.page + 1)}>Próxima →</Link> : <span aria-hidden="true" />}
    </nav>}
    <aside className={styles.note}>
      <strong>Como funciona a posição reservada</strong>
      <p>A cada cinco resultados, uma posição destaca o perfil compatível cadastrado mais recentemente. Essa posição não altera funções, experiência ou reputação e vem identificada no cartão.</p>
    </aside>
  </section>;
}
