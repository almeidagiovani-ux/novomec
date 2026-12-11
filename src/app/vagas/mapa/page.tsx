import { privatePageMetadata } from "@/app/_lib/seo-metadata";
import Link from "next/link";
import { buildPublicWorkplaceMapPlaces, type MapVacancyFilters } from "@/domain/vacancy-rules";
import { getActiveVacancyFunctions, listMapVacancySignals, listOpenVacancies, type VacancyFilters } from "@/server/vacancies";
import { GoogleWorkplaceMap } from "./workplace-map";
import { MapPlacesFallback, UnmappedOpenVacancies } from "./map-list-fallback";
import styles from "../vacancies.module.css";
import mapStyles from "./map.module.css";

export const metadata = privatePageMetadata;

type Query = {
  type?: string;
  function?: string;
  q?: string;
  city?: string;
  neighborhood?: string;
  open?: string;
  frequent?: string;
  layers?: string;
};

export default async function VacancyMapPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const layersSpecified = query.layers === "1";
  const openNow = layersSpecified ? query.open === "1" : true;
  const frequent = layersSpecified ? query.frequent === "1" : true;
  const now = new Date();
  const mapFilters: MapVacancyFilters = {
    type: query.type,
    functionSlug: query.function,
    search: query.q,
    city: query.city,
    neighborhood: query.neighborhood,
    openNow,
    frequent,
  };
  const vacancyFilters: VacancyFilters = {
    type: query.type,
    functionSlug: query.function,
    search: query.q,
    city: query.city,
    neighborhood: query.neighborhood,
  };
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() ?? "";
  const mapId = process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID?.trim() ?? "";
  const mapConfigured = Boolean(apiKey && mapId);
  const [functions, fallbackVacancies, mapSignals] = await Promise.all([
    getActiveVacancyFunctions(),
    listOpenVacancies(vacancyFilters, now, { limit: 100 }),
    listMapVacancySignals(now),
  ]);
  const places = buildPublicWorkplaceMapPlaces(mapSignals, mapFilters, now);
  const authorizedOpenPlaces = buildPublicWorkplaceMapPlaces(mapSignals, {
    ...mapFilters,
    openNow: true,
    frequent: false,
  }, now);
  const mappedOpenVacancyIds = new Set(authorizedOpenPlaces.flatMap((place) => place.openVacancies.map((vacancy) => vacancy.id)));
  const unmappedOpenVacancies = openNow
    ? fallbackVacancies.filter((vacancy) => !mappedOpenVacancyIds.has(vacancy.id))
    : [];
  return <section className={`${styles.page} ${mapStyles.page}`}>
    <Link className={styles.back} href="/vagas">← Voltar às vagas</Link>
    <header className={styles.intro}>
      <p className={styles.eyebrow}>Limeira e região · descoberta no mapa</p>
      <h1>Veja onde há oportunidades</h1>
      <p>Explore vagas abertas e estabelecimentos com histórico recente de publicação. São sinais diferentes; um local pode aparecer nos dois.</p>
    </header>

    <form className={styles.filter} method="get" action="/vagas/mapa">
      <input type="hidden" name="layers" value="1" />
      <label>Buscar<input type="search" name="q" maxLength={100} defaultValue={query.q ?? ""} placeholder="Função ou estabelecimento" /></label>
      <label>Tipo de vaga<select name="type" defaultValue={query.type ?? ""}><option value="">Todos</option><option value="diaria">Diária</option><option value="fixa">Vaga fixa</option></select></label>
      <label>Função<select name="function" defaultValue={query.function ?? ""}><option value="">Todas as funções</option>{functions.map((item) => <option value={item.slug} key={item.slug}>{item.name}</option>)}</select></label>
      <label>Cidade<input type="search" name="city" maxLength={80} defaultValue={query.city ?? ""} placeholder="Ex.: Limeira" /></label>
      <label>Bairro<input type="search" name="neighborhood" maxLength={80} defaultValue={query.neighborhood ?? ""} placeholder="Ex.: Centro" /></label>
      <fieldset className={mapStyles.layers}>
        <legend>{mapConfigured ? "Camadas do mapa" : "Grupos da lista"}</legend>
        <label><input type="checkbox" name="open" value="1" defaultChecked={openNow} /> <span><strong>Vagas abertas agora</strong><small>Status aberta e prazo vigente, com local comercial autorizado.</small></span></label>
        <label><input type="checkbox" name="frequent" value="1" defaultChecked={frequent} /> <span><strong>Costumam contratar</strong><small>Três ou mais vagas distintas publicadas nos últimos 90 dias.</small></span></label>
      </fieldset>
      <button type="submit">Aplicar filtros</button>
    </form>

    {mapConfigured ? <GoogleWorkplaceMap apiKey={apiKey} mapId={mapId} places={places} /> : <>
      <section className={mapStyles.notConfigured} aria-labelledby="map-config-heading">
        <span className={mapStyles.statusIcon} aria-hidden="true">i</span>
        <div>
          <h2 id="map-config-heading">Google Maps ainda não está configurado</h2>
          <p>O mapa real ainda não foi configurado. Você já pode explorar estes dois grupos na lista; não exibimos um mapa simulado nem carregamos serviços externos.</p>
        </div>
      </section>
      <MapPlacesFallback places={places} openNow={openNow} frequent={frequent} />
      <UnmappedOpenVacancies vacancies={unmappedOpenVacancies} />
      <div className={styles.toolbar}><h2>Vagas abertas na lista completa</h2><Link className={styles.secondary} href="/vagas">Abrir lista completa e paginação</Link></div>
    </>}
    {mapConfigured && <UnmappedOpenVacancies vacancies={unmappedOpenVacancies} />}
    {process.env.NODE_ENV === "development" && process.env.DEMO_MODE === "true" && !mapConfigured && <p className={mapStyles.fixtureLink}><Link href="/dev/mapa-fixture">Abrir fixture local de QA (dados fictícios, sem gravação)</Link></p>}
  </section>;
}
