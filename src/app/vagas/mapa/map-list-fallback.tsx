import Link from "next/link";
import type { PublicWorkplaceMapPlace } from "@/domain/vacancy-rules";
import type { listOpenVacancies } from "@/server/vacancies";
import styles from "./map.module.css";
import vacancyStyles from "../vacancies.module.css";

type OpenVacancy = Pick<Awaited<ReturnType<typeof listOpenVacancies>>[number],
  "id" | "type" | "title" | "establishmentName" | "functionName" | "city" | "neighborhood" | "workDate" |
  "startsAt" | "endsAt" | "endsNextDay" | "amountCents" | "demo"
>;

function formatAmount(cents: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "medium" })
    .format(new Date(`${value}T12:00:00-03:00`));
}

function OpenVacancyLinks({ place, linksEnabled }: { place: PublicWorkplaceMapPlace; linksEnabled: boolean }) {
  return place.openVacancies.length ? <ul className={styles.openList}>
    {place.openVacancies.map((vacancy) => <li key={vacancy.id}>
      {linksEnabled ? <Link href={`/vagas/${vacancy.id}`}><strong>{vacancy.title}</strong><span>{vacancy.functionName} · {formatDate(vacancy.workDate)} · {vacancy.startsAt.slice(0, 5)}–{vacancy.endsAt.slice(0, 5)}{vacancy.endsNextDay ? " (+1 dia)" : ""}</span><span>{formatAmount(vacancy.amountCents)}{vacancy.type === "diaria" ? " por diária" : " por período"}</span></Link> : <div className={styles.openVacancyText}><strong>{vacancy.title}</strong><span>{vacancy.functionName} · {formatDate(vacancy.workDate)} · {vacancy.startsAt.slice(0, 5)}–{vacancy.endsAt.slice(0, 5)}{vacancy.endsNextDay ? " (+1 dia)" : ""}</span><span>{formatAmount(vacancy.amountCents)}{vacancy.type === "diaria" ? " por diária" : " por período"}</span></div>}
    </li>)}
  </ul> : null;
}

function PlaceCard({ place, linksEnabled }: { place: PublicWorkplaceMapPlace; linksEnabled: boolean }) {
  return <article className={styles.placeCard}>
    <div className={styles.fallbackPlaceHeading}>
      <strong>{place.establishmentName}</strong>
      <span>{place.neighborhood} · {place.city}</span>
    </div>
    <div className={styles.placeLabels}>
      {place.hasOpenNow && <span className={styles.openLabel}>Vagas abertas agora · {place.openVacancies.length}</span>}
      {place.hasFrequentHistory && <span className={styles.frequentLabel}>Costumam contratar · {place.publicationsLast90Days} em 90 dias</span>}
    </div>
    {place.hasFrequentHistory && !place.hasOpenNow && <p className={styles.noOpenJobs}>O histórico mostra publicações recentes; isso não significa que exista uma vaga aberta agora.</p>}
    <OpenVacancyLinks place={place} linksEnabled={linksEnabled} />
  </article>;
}

export function UnmappedOpenVacancies({ vacancies, linksEnabled = true }: { vacancies: OpenVacancy[]; linksEnabled?: boolean }) {
  if (!vacancies.length) return null;
  const withoutPublicPoint = vacancies.filter((item) => !item.demo);
  const demonstrations = vacancies.filter((item) => item.demo);
  const cards = (items: OpenVacancy[]) => <ul className={styles.unmappedList}>
    {items.map((item) => <li key={item.id}>
      <article className={vacancyStyles.card}>
        <div className={vacancyStyles.cardTop}><span className={vacancyStyles.badge}>{item.type === "diaria" ? "Diária" : "Vaga fixa"}</span><span>{item.functionName}</span>{item.demo && <span className={vacancyStyles.demoBadge}>Demonstração fictícia</span>}</div>
        <h3>{linksEnabled ? <Link className={vacancyStyles.detailLink} href={`/vagas/${item.id}`}>{item.title}</Link> : item.title}</h3>
        <p className={vacancyStyles.business}>{item.establishmentName}</p>
        <div className={vacancyStyles.details}><span>{item.neighborhood} · {item.city}</span><span>{formatDate(item.workDate)}</span><span>{item.startsAt.slice(0, 5)}–{item.endsAt.slice(0, 5)}{item.endsNextDay ? " (+1 dia)" : ""}</span></div>
        <footer className={vacancyStyles.cardFooter}><span className={vacancyStyles.payment}>{formatAmount(item.amountCents)}{item.type === "diaria" ? " por diária" : " por período"}</span>{linksEnabled && <Link className={vacancyStyles.secondary} href={`/vagas/${item.id}`}>Ver detalhes</Link>}</footer>
      </article>
    </li>)}
  </ul>;
  return <section className={styles.unmappedSection} aria-labelledby="unmapped-vacancies-heading">
    <div className={styles.fallbackSectionHeading}>
      <div><p className={styles.layerNote}>Alternativa em lista</p><h2 id="unmapped-vacancies-heading">Vagas abertas sem marcador no mapa</h2></div>
      <span>{vacancies.length}</span>
    </div>
    <p>Vagas sem localização comercial autorizada permanecem na lista e não viram marcadores. Exemplos fictícios também ficam fora do mapa e estão separados abaixo.</p>
    {withoutPublicPoint.length > 0 && <section className={styles.unmappedGroup} aria-labelledby="unmapped-public-heading"><h3 id="unmapped-public-heading">Sem localização comercial autorizada</h3>{cards(withoutPublicPoint)}</section>}
    {demonstrations.length > 0 && <section className={styles.unmappedGroup} aria-labelledby="unmapped-demo-heading"><h3 id="unmapped-demo-heading">Exemplos de demonstração · fora do mapa</h3>{cards(demonstrations)}</section>}
  </section>;
}

export function MapPlacesFallback({ places, openNow, frequent, linksEnabled = true }: {
  places: PublicWorkplaceMapPlace[];
  openNow: boolean;
  frequent: boolean;
  linksEnabled?: boolean;
}) {
  const openPlaces = places.filter((place) => place.hasOpenNow);
  const frequentPlaces = places.filter((place) => place.hasFrequentHistory);

  return <section className={styles.fallbackExplorer} aria-labelledby="fallback-list-heading">
    <header className={styles.explorerHeading}>
      <div><p className={styles.layerNote}>Sem mapa · lista acessível</p><h2 id="fallback-list-heading">Locais por tipo de sinal</h2></div>
      <p>{openNow || frequent ? `${places.length} ${places.length === 1 ? "local" : "locais"} correspondem aos filtros` : "Nenhuma camada selecionada"}</p>
    </header>
    {!openNow && !frequent && <p className={styles.noPlaces}>Ative “Vagas abertas agora”, “Costumam contratar” ou as duas opções e aplique os filtros.</p>}
    {openNow && <section className={styles.fallbackGroup} aria-labelledby="fallback-open-heading">
      <div className={styles.fallbackSectionHeading}><h3 id="fallback-open-heading">Vagas abertas agora</h3><span>{openPlaces.length}</span></div>
      <p>Vagas com status aberto, prazo vigente e ponto comercial autorizado.</p>
      {openPlaces.length ? <ul className={styles.placeList}>{openPlaces.map((place) => <li key={place.id}><PlaceCard place={place} linksEnabled={linksEnabled} /></li>)}</ul> : <p className={styles.noPlaces}>Nenhum estabelecimento com vaga aberta e localização autorizada atende aos filtros.</p>}
    </section>}
    {frequent && <section className={styles.fallbackGroup} aria-labelledby="fallback-frequent-heading">
      <div className={styles.fallbackSectionHeading}><h3 id="fallback-frequent-heading">Costumam contratar</h3><span>{frequentPlaces.length}</span></div>
      <p>Estabelecimentos com pelo menos três vagas distintas publicadas nos últimos 90 dias. Esse histórico não significa que haja vaga aberta agora.</p>
      {frequentPlaces.length ? <ul className={styles.placeList}>{frequentPlaces.map((place) => <li key={place.id}><PlaceCard place={place} linksEnabled={linksEnabled} /></li>)}</ul> : <p className={styles.noPlaces}>Nenhum estabelecimento recorrente com local autorizado atende aos filtros.</p>}
    </section>}
  </section>;
}
