import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { buildPublicWorkplaceMapPlaces, type MapVacancyFilters, type MapVacancySignal } from "@/domain/vacancy-rules";
import { demoAllowed } from "@/server/demo-policy";
import { MapPlacesFallback, UnmappedOpenVacancies } from "@/app/vagas/mapa/map-list-fallback";
import { GoogleWorkplaceMap } from "@/app/vagas/mapa/workplace-map";
import type { listOpenVacancies } from "@/server/vacancies";
import mapStyles from "@/app/vagas/mapa/map.module.css";
import vacancyStyles from "@/app/vagas/vacancies.module.css";

type Query = { layers?: string; open?: string; frequent?: string; q?: string; type?: string };
type FixtureOpenVacancy = Pick<Awaited<ReturnType<typeof listOpenVacancies>>[number],
  "id" | "type" | "title" | "establishmentName" | "functionName" | "city" | "neighborhood" | "workDate" |
  "startsAt" | "endsAt" | "endsNextDay" | "amountCents" | "demo"
>;

function addDays(date: Date, days: number) {
  const value = new Date(date);
  value.setDate(value.getDate() + days);
  return value.toLocaleDateString("en-CA");
}

function makeSignal(input: {
  id: string;
  ownerUserId: string;
  establishmentName: string;
  status: "aberta" | "cancelada";
  createdDaysAgo: number;
  latitude: number;
  longitude: number;
  now: Date;
}): MapVacancySignal {
  return {
    id: input.id,
    ownerUserId: input.ownerUserId,
    demo: false,
    status: input.status,
    createdAt: new Date(input.now.getTime() - input.createdDaysAgo * 24 * 60 * 60 * 1000),
    closesAt: input.status === "aberta" ? new Date(input.now.getTime() + 24 * 60 * 60 * 1000) : new Date(input.now.getTime() - 1),
    workplaceAddress: `Endereço fictício de QA ${input.ownerUserId}`,
    latitude: input.latitude,
    longitude: input.longitude,
    establishmentName: input.establishmentName,
    title: "Garçom · exemplo de QA",
    functionSlug: "garcom",
    functionName: "Garçom",
    type: "diaria",
    city: "Limeira",
    neighborhood: "Centro",
    workDate: addDays(input.now, 10),
    startsAt: "18:00",
    endsAt: "23:00",
    endsNextDay: false,
    amountCents: 18_000,
  };
}

function fixtures(now: Date) {
  const signals = [
    makeSignal({ id: "fixture-open-1", ownerUserId: "fixture-open", establishmentName: "Café do Largo · QA", status: "aberta", createdDaysAgo: 2, latitude: -22.5601, longitude: -47.4001, now }),
    makeSignal({ id: "fixture-frequent-1", ownerUserId: "fixture-frequent", establishmentName: "Cozinha da Praça · QA", status: "cancelada", createdDaysAgo: 8, latitude: -22.5611, longitude: -47.4011, now }),
    makeSignal({ id: "fixture-frequent-2", ownerUserId: "fixture-frequent", establishmentName: "Cozinha da Praça · QA", status: "cancelada", createdDaysAgo: 42, latitude: -22.5611, longitude: -47.4011, now }),
    makeSignal({ id: "fixture-frequent-3", ownerUserId: "fixture-frequent", establishmentName: "Cozinha da Praça · QA", status: "cancelada", createdDaysAgo: 87, latitude: -22.5611, longitude: -47.4011, now }),
    makeSignal({ id: "fixture-both-1", ownerUserId: "fixture-both", establishmentName: "Bistrô Amarelo · QA", status: "aberta", createdDaysAgo: 3, latitude: -22.5621, longitude: -47.4021, now }),
    makeSignal({ id: "fixture-both-2", ownerUserId: "fixture-both", establishmentName: "Bistrô Amarelo · QA", status: "cancelada", createdDaysAgo: 31, latitude: -22.5621, longitude: -47.4021, now }),
    makeSignal({ id: "fixture-both-3", ownerUserId: "fixture-both", establishmentName: "Bistrô Amarelo · QA", status: "cancelada", createdDaysAgo: 63, latitude: -22.5621, longitude: -47.4021, now }),
  ];
  const unmapped: FixtureOpenVacancy[] = [{
    id: "fixture-unmapped-open",
    type: "diaria",
    title: "Auxiliar de salão · sem ponto autorizado · QA",
    establishmentName: "Cantina de Exemplo · QA",
    functionName: "Auxiliar de salão",
    city: "Limeira",
    neighborhood: "Vila Cláudia",
    workDate: addDays(now, 12),
    startsAt: "17:00",
    endsAt: "22:00",
    endsNextDay: false,
    amountCents: 16_000,
    demo: false,
  }];
  return { signals, unmapped };
}

export default async function MapFixturePage({ searchParams }: { searchParams: Promise<Query> }) {
  const requestHeaders = await headers();
  const host = (requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host"))?.split(",")[0]?.trim() ?? "";
  const protocol = (requestHeaders.get("x-forwarded-proto") ?? "http").split(",")[0]?.trim();
  if (!demoAllowed({
    development: process.env.NODE_ENV === "development",
    enabled: process.env.DEMO_MODE === "true",
    origin: host ? `${protocol}://${host}` : null,
    host,
    database: process.env.DATABASE_URL,
  })) notFound();

  const query = await searchParams;
  const layersSpecified = query.layers === "1";
  const openNow = layersSpecified ? query.open === "1" : true;
  const frequent = layersSpecified ? query.frequent === "1" : true;
  const now = new Date();
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() ?? "";
  const mapId = process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID?.trim() ?? "";
  const mapConfigured = Boolean(apiKey && mapId);
  const { signals, unmapped } = fixtures(now);
  const filters: MapVacancyFilters = {
    search: query.q,
    type: query.type,
    city: "Limeira",
    openNow,
    frequent,
  };
  const places = buildPublicWorkplaceMapPlaces(signals, filters, now);
  const filteredUnmapped = openNow && (!query.type || query.type === "diaria") &&
    (!query.q || ["auxiliar de salão", "sem ponto autorizado", "Limeira", "Vila Cláudia"].some((text) => text.toLocaleLowerCase("pt-BR").includes(query.q!.trim().toLocaleLowerCase("pt-BR"))))
    ? unmapped
    : [];

  return <main className={vacancyStyles.page}>
    <Link className={vacancyStyles.back} href="/vagas/mapa">← Voltar ao mapa</Link>
    <section className={mapStyles.notConfigured} aria-labelledby="fixture-heading">
      <span className={mapStyles.statusIcon} aria-hidden="true">QA</span>
      <div>
        <h1 id="fixture-heading">Fixture local de QA · somente dados fictícios</h1>
        <p>Nenhum registro é gravado no banco e nenhum endereço real é usado. Atualizar esta página reinicia os exemplos.</p>
        <p className={mapStyles.fixtureConfig}>Chave Maps: {apiKey ? "presente" : "ausente"} · Map ID: {mapId ? "presente" : "ausente"}. Os valores nunca são exibidos.</p>
        <p>{mapConfigured ? "O mapa real está preparado para revisão, mas só carrega após ação explícita no controle abaixo." : "Sem os dois valores, esta fixture mantém a lista e não apresenta um mapa simulado."}</p>
      </div>
    </section>
    <form className={vacancyStyles.filter} method="get" action="/dev/mapa-fixture">
      <input type="hidden" name="layers" value="1" />
      <label>Buscar<input type="search" name="q" defaultValue={query.q ?? ""} placeholder="Nome do estabelecimento" /></label>
      <label>Tipo de vaga<select name="type" defaultValue={query.type ?? ""}><option value="">Todos</option><option value="diaria">Diária</option><option value="fixa">Vaga fixa</option></select></label>
      <fieldset className={mapStyles.layers}>
        <legend>Grupos da lista</legend>
        <label><input type="checkbox" name="open" value="1" defaultChecked={openNow} /><span><strong>Vagas abertas agora</strong><small>Status aberto e prazo vigente.</small></span></label>
        <label><input type="checkbox" name="frequent" value="1" defaultChecked={frequent} /><span><strong>Costumam contratar</strong><small>Três publicações fictícias na janela móvel de 90 dias.</small></span></label>
      </fieldset>
      <button className={vacancyStyles.primary} type="submit">Aplicar filtros</button>
    </form>
    {mapConfigured
      ? <GoogleWorkplaceMap apiKey={apiKey} mapId={mapId} places={places} linksEnabled={false} />
      : <MapPlacesFallback places={places} openNow={openNow} frequent={frequent} linksEnabled={false} />}
    <UnmappedOpenVacancies vacancies={filteredUnmapped} linksEnabled={false} />
    <p>Esta página não consulta nem altera o banco. Os nomes, vagas, datas e pontos são exemplos gerados em memória para o reteste dos filtros.</p>
  </main>;
}
