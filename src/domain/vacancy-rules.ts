export type VacancyType = "diaria" | "fixa";
export type VacancyStatus = "aberta" | "cancelada" | "fechada_com_alguem";

export type VacancyDraft = {
  title: string;
  type: string;
  functionSlug: string;
  description: string;
  workDate: string;
  startsAt: string;
  endsAt: string;
  endsNextDay: boolean;
  amount: string;
  closesOn: string;
  publishWorkplaceAddress: boolean;
  latitude?: string;
  longitude?: string;
};

export type ValidVacancy = Omit<VacancyDraft, "type" | "amount" | "latitude" | "longitude"> & {
  type: VacancyType;
  amountCents: number;
  closesAt: Date;
  latitude: number | null;
  longitude: number | null;
};

export function parseAmountCents(value: string): number | null {
  const clean = value.trim().replace(/\s|R\$/gi, "");
  const normalized = clean.includes(",")
    ? clean.replace(/\./g, "").replace(",", ".")
    : clean;
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const amount = Number(normalized);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) return null;
  return Math.round(amount * 100);
}

function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function localDate(now: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
}

export function validateVacancyDraft(
  input: VacancyDraft,
  activeFunctions: readonly string[],
  now = new Date(),
): { ok: true; value: ValidVacancy } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const title = input.title.trim();
  const description = input.description.trim();
  const type = input.type;
  const amountCents = parseAmountCents(input.amount);
  const rawLatitude = input.latitude?.trim() ?? "";
  const rawLongitude = input.longitude?.trim() ?? "";
  const hasCoordinates = Boolean(rawLatitude || rawLongitude);
  const latitude = rawLatitude ? Number(rawLatitude.replace(",", ".")) : null;
  const longitude = rawLongitude ? Number(rawLongitude.replace(",", ".")) : null;
  if (title.length < 4 || title.length > 100) errors.title = "Use um título entre 4 e 100 caracteres.";
  if (type !== "diaria" && type !== "fixa") errors.type = "Escolha diária ou vaga fixa.";
  if (!activeFunctions.includes(input.functionSlug)) errors.functionSlug = "Escolha uma função disponível.";
  if (description.length < 20 || description.length > 1500) errors.description = "Descreva a vaga em 20 a 1.500 caracteres.";
  if (!isDate(input.workDate) || input.workDate < localDate(now)) errors.workDate = "Escolha uma data válida que ainda não passou.";
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.startsAt)) errors.startsAt = "Informe um horário válido.";
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.endsAt)) errors.endsAt = "Informe um horário válido.";
  if (input.startsAt && input.endsAt && (input.endsNextDay ? input.startsAt <= input.endsAt : input.startsAt >= input.endsAt)) {
    errors.endsAt = "O horário final precisa vir depois do inicial; marque a opção de dia seguinte quando necessário.";
  }
  if (amountCents === null) errors.amount = "Informe um valor positivo de até R$ 1.000.000,00.";
  if (!isDate(input.closesOn) || input.closesOn < localDate(now)) errors.closesOn = "Escolha um prazo válido para receber candidaturas.";
  if (type === "diaria" && isDate(input.closesOn) && isDate(input.workDate) && input.closesOn > input.workDate) {
    errors.closesOn = "A diária precisa sair da lista até a data do serviço.";
  }
  if (hasCoordinates && !input.publishWorkplaceAddress) {
    errors.latitude = "Autorize a localização comercial antes de informar coordenadas públicas.";
    errors.longitude = "Autorize a localização comercial antes de informar coordenadas públicas.";
  }
  if (Boolean(rawLatitude) !== Boolean(rawLongitude)) {
    errors.latitude = "Informe latitude e longitude juntas para posicionar o estabelecimento.";
    errors.longitude = "Informe latitude e longitude juntas para posicionar o estabelecimento.";
  }
  if (rawLatitude && (latitude === null || !Number.isFinite(latitude) || latitude < -90 || latitude > 90)) {
    errors.latitude = "Use uma latitude entre -90 e 90.";
  }
  if (rawLongitude && (longitude === null || !Number.isFinite(longitude) || longitude < -180 || longitude > 180)) {
    errors.longitude = "Use uma longitude entre -180 e 180.";
  }

  if (Object.keys(errors).length || amountCents === null || (type !== "diaria" && type !== "fixa")) return { ok: false, errors };
  const closesAtLocal = type === "diaria"
    ? `${input.closesOn}T${input.startsAt}:00-03:00`
    : `${input.closesOn}T23:59:59-03:00`;
  const closesAt = new Date(closesAtLocal);
  if (!Number.isFinite(closesAt.valueOf()) || closesAt <= now) return { ok: false, errors: { ...errors, closesOn: "O prazo precisa terminar no futuro." } };

  return {
    ok: true,
    value: { ...input, title, description, type, amountCents, closesAt, latitude, longitude },
  };
}

export type VacancyForList = {
  id: string;
  type: VacancyType;
  status: VacancyStatus;
  title: string;
  functionSlug: string;
  city: string;
  neighborhood: string;
  closesAt: Date;
};

export function filterOpenVacancies<T extends VacancyForList>(
  vacancies: readonly T[],
  filters: { type?: string; functionSlug?: string; search?: string },
  now = new Date(),
): T[] {
  const search = filters.search?.trim().toLocaleLowerCase("pt-BR");
  return vacancies.filter((vacancy) =>
    vacancy.status === "aberta" && vacancy.closesAt > now &&
    (!filters.type || vacancy.type === filters.type) &&
    (!filters.functionSlug || vacancy.functionSlug === filters.functionSlug) &&
    (!search || [vacancy.title, vacancy.city, vacancy.neighborhood].some((value) => value.toLocaleLowerCase("pt-BR").includes(search))),
  );
}

export type MapVacancySignal = {
  id: string;
  ownerUserId: string;
  status: VacancyStatus;
  createdAt: Date;
  closesAt: Date;
  workplaceAddress: string | null;
  latitude: number | null;
  longitude: number | null;
  demo?: boolean;
  establishmentName?: string;
  title?: string;
  functionSlug?: string;
  functionName?: string;
  type?: VacancyType;
  city?: string;
  neighborhood?: string;
  workDate?: string;
  startsAt?: string;
  endsAt?: string;
  endsNextDay?: boolean;
  amountCents?: number;
};

export type MapVacancyFilters = {
  type?: string;
  functionSlug?: string;
  search?: string;
  city?: string;
  neighborhood?: string;
  openNow: boolean;
  frequent: boolean;
};

export type PublicWorkplaceMapPlace = {
  id: string;
  establishmentName: string;
  city: string;
  neighborhood: string;
  latitude: number;
  longitude: number;
  openVacancies: {
    id: string;
    title: string;
    type: VacancyType;
    functionName: string;
    workDate: string;
    startsAt: string;
    endsAt: string;
    endsNextDay: boolean;
    amountCents: number;
    closesAt: Date;
  }[];
  hasOpenNow: boolean;
  hasFrequentHistory: boolean;
  publicationsLast90Days: number;
};

function hasPublicWorkplacePoint(item: MapVacancySignal) {
  return item.demo !== true && Boolean(item.workplaceAddress?.trim()) &&
    item.latitude !== null && item.longitude !== null &&
    Number.isFinite(item.latitude) && Number.isFinite(item.longitude) &&
    item.latitude >= -90 && item.latitude <= 90 &&
    item.longitude >= -180 && item.longitude <= 180;
}

function mapFilterMatches(item: MapVacancySignal, filters: MapVacancyFilters) {
  const search = filters.search?.trim().toLocaleLowerCase("pt-BR");
  const matchesSearch = !search || [item.title, item.establishmentName, item.functionName, item.city, item.neighborhood]
    .some((value) => value?.toLocaleLowerCase("pt-BR").includes(search));
  return (!filters.type || item.type === filters.type) &&
    (!filters.functionSlug || item.functionSlug === filters.functionSlug) &&
    (!filters.city?.trim() || item.city?.toLocaleLowerCase("pt-BR").includes(filters.city.trim().toLocaleLowerCase("pt-BR"))) &&
    (!filters.neighborhood?.trim() || item.neighborhood?.toLocaleLowerCase("pt-BR").includes(filters.neighborhood.trim().toLocaleLowerCase("pt-BR"))) &&
    matchesSearch;
}

/**
 * Build the public Google Maps layer from vacancies that have an explicit
 * commercial-address opt-in and a complete, validated coordinate pair.
 * Residential profile data is never an input to this projection.
 */
export function buildPublicWorkplaceMapPlaces(
  vacancies: readonly MapVacancySignal[],
  filters: MapVacancyFilters,
  now = new Date(),
): PublicWorkplaceMapPlace[] {
  if (!filters.openNow && !filters.frequent) return [];
  const since = now.getTime() - 90 * 24 * 60 * 60 * 1000;
  const recentIdsByOwner = new Map<string, Set<string>>();
  for (const item of vacancies) {
    const publishedAt = item.createdAt.getTime();
    if (item.demo === true || publishedAt < since || publishedAt > now.getTime()) continue;
    const ids = recentIdsByOwner.get(item.ownerUserId) ?? new Set<string>();
    ids.add(item.id);
    recentIdsByOwner.set(item.ownerUserId, ids);
  }

  const openByLocation = new Map<string, { ownerUserId: string; rows: MapVacancySignal[] }>();
  const recentByOwner = new Map<string, MapVacancySignal[]>();
  for (const item of vacancies) {
    if (!hasPublicWorkplacePoint(item) || !mapFilterMatches(item, filters)) continue;
    if (item.status === "aberta" && item.closesAt > now) {
      const key = `${item.ownerUserId}\u0000${item.latitude},${item.longitude}`;
      const location = openByLocation.get(key) ?? { ownerUserId: item.ownerUserId, rows: [] };
      location.rows.push(item);
      openByLocation.set(key, location);
    }
    if (item.createdAt.getTime() >= since && item.createdAt.getTime() <= now.getTime()) {
      const recent = recentByOwner.get(item.ownerUserId) ?? [];
      recent.push(item);
      recentByOwner.set(item.ownerUserId, recent);
    }
  }

  const owners = new Set([...openByLocation.values()].map((item) => item.ownerUserId));
  if (filters.frequent) for (const ownerUserId of recentByOwner.keys()) owners.add(ownerUserId);
  const places: Omit<PublicWorkplaceMapPlace, "id">[] = [];
  for (const ownerUserId of owners) {
    const recentRows = filters.frequent ? recentByOwner.get(ownerUserId) ?? [] : [];
    const publicationsLast90Days = recentIdsByOwner.get(ownerUserId)?.size ?? 0;
    const latestFrequentPoint = publicationsLast90Days >= 3
      ? [...recentRows].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0]
      : undefined;
    const frequentLocationKey = latestFrequentPoint
      ? `${ownerUserId}\u0000${latestFrequentPoint.latitude},${latestFrequentPoint.longitude}`
      : "";
    const openLocations = [...openByLocation.entries()]
      .filter(([, location]) => location.ownerUserId === ownerUserId)
      .map(([key]) => key);
    const locationKeys = new Set(openLocations);
    if (filters.frequent && latestFrequentPoint) locationKeys.add(frequentLocationKey);

    for (const key of locationKeys) {
      const openRows = filters.openNow ? openByLocation.get(key)?.rows ?? [] : [];
      const hasOpenNow = openRows.length > 0;
      const hasFrequentHistory = filters.frequent && key === frequentLocationKey && Boolean(latestFrequentPoint);
      if (!hasOpenNow && !hasFrequentHistory) continue;
      const pointSource = openRows[0] ?? latestFrequentPoint;
      if (!pointSource || !hasPublicWorkplacePoint(pointSource)) continue;
      const openVacancies = openRows
        .filter((item) => item.type === "diaria" || item.type === "fixa")
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .map((item) => ({
          id: item.id,
          title: item.title ?? "Vaga aberta",
          type: item.type as VacancyType,
          functionName: item.functionName ?? item.functionSlug ?? "Função",
          workDate: item.workDate ?? "",
          startsAt: item.startsAt ?? "",
          endsAt: item.endsAt ?? "",
          endsNextDay: item.endsNextDay ?? false,
          amountCents: item.amountCents ?? 0,
          closesAt: item.closesAt,
        }));

      places.push({
        establishmentName: pointSource.establishmentName?.trim() || "Estabelecimento",
        city: pointSource.city?.trim() || "",
        neighborhood: pointSource.neighborhood?.trim() || "",
        latitude: pointSource.latitude!,
        longitude: pointSource.longitude!,
        openVacancies,
        hasOpenNow,
        hasFrequentHistory,
        publicationsLast90Days,
      });
    }
  }
  return places
    .sort((a, b) => a.establishmentName.localeCompare(b.establishmentName, "pt-BR") || a.latitude - b.latitude || a.longitude - b.longitude)
    .map((place, index) => ({ ...place, id: `local-${index + 1}` }));
}

export function mapResults(vacancies: readonly MapVacancySignal[], mode: "abertas-agora", now?: Date): MapVacancySignal[];
export function mapResults(vacancies: readonly MapVacancySignal[], mode: "contratantes-frequentes", now?: Date): (MapVacancySignal & { publicationsLast90Days: number })[];
export function mapResults(
  vacancies: readonly MapVacancySignal[],
  mode: "abertas-agora" | "contratantes-frequentes",
  now = new Date(),
): MapVacancySignal[] | (MapVacancySignal & { publicationsLast90Days: number })[] {
  const recentSince = now.getTime() - 90 * 24 * 60 * 60 * 1000;
  if (mode === "abertas-agora") return vacancies.filter((item) => item.status === "aberta" && item.closesAt > now && hasPublicWorkplacePoint(item));

  const recentIdsByOwner = new Map<string, Set<string>>();
  for (const item of vacancies) {
    const publishedAt = item.createdAt.getTime();
    if (item.demo === true || publishedAt < recentSince || publishedAt > now.getTime()) continue;
    const ids = recentIdsByOwner.get(item.ownerUserId) ?? new Set<string>();
    ids.add(item.id);
    recentIdsByOwner.set(item.ownerUserId, ids);
  }
  const chosen = new Map<string, MapVacancySignal>();
  for (const item of vacancies) {
    const publicationsLast90Days = recentIdsByOwner.get(item.ownerUserId)?.size ?? 0;
    if (item.demo === true || publicationsLast90Days < 3 || !hasPublicWorkplacePoint(item)) continue;
    const current = chosen.get(item.ownerUserId);
    if (!current || current.createdAt < item.createdAt) chosen.set(item.ownerUserId, item);
  }
  return [...chosen.values()].map((item) => ({
    ...item,
    publicationsLast90Days: recentIdsByOwner.get(item.ownerUserId)?.size ?? 0,
  }));
}
