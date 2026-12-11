import type { AvailabilityExceptionKind, ExperienceLevel } from "@/db/schema";
import { accountModeOf } from "./login-modes.ts";

export type ProfileInput = {
  worker: boolean;
  hirer: boolean;
  displayName: string;
  city: string;
  neighborhood: string;
  postalCode?: string;
  street?: string;
  streetNumber?: string;
  complement?: string;
  state?: string;
  bio: string;
  establishmentName: string;
  establishmentCity: string;
  establishmentNeighborhood: string;
  establishmentPostalCode?: string;
  establishmentStreet?: string;
  establishmentStreetNumber?: string;
  establishmentComplement?: string;
  establishmentState?: string;
  functions: { slug: string; level: string }[];
  availabilityWindows: { weekday: number; startTime: string; endTime: string; endsNextDay: boolean }[];
  availabilityExceptions: { date: string; kind: string; startTime?: string; endTime?: string; endsNextDay?: boolean }[];
};

export type NormalizedProfileInput = Omit<ProfileInput, "functions" | "availabilityWindows" | "availabilityExceptions" | "postalCode" | "street" | "streetNumber" | "complement" | "state" | "establishmentPostalCode" | "establishmentStreet" | "establishmentStreetNumber" | "establishmentComplement" | "establishmentState"> & {
  displayName: string;
  city: string;
  neighborhood: string;
  bio: string;
  establishmentName: string;
  establishmentCity: string;
  establishmentNeighborhood: string;
  postalCode?: string | null;
  street?: string | null;
  streetNumber?: string | null;
  complement?: string | null;
  state?: string | null;
  establishmentPostalCode?: string | null;
  establishmentStreet?: string | null;
  establishmentStreetNumber?: string | null;
  establishmentComplement?: string | null;
  establishmentState?: string | null;
  functions: { slug: string; level: ExperienceLevel }[];
  availabilityWindows: { weekday: number; startTime: string; endTime: string; endsNextDay: boolean }[];
  availabilityExceptions: { date: string; kind: AvailabilityExceptionKind; startTime?: string; endTime?: string; endsNextDay?: boolean }[];
};

export type ProfileValidation =
  | { ok: true; value: NormalizedProfileInput }
  | { ok: false; errors: Record<string, string> };

const levels = new Set<ExperienceLevel>(["iniciante", "intermediario", "experiente"]);
const exceptionKinds = new Set<AvailabilityExceptionKind>(["disponivel", "indisponivel"]);
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function clean(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeCep(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits || null;
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function parseAvailabilityExceptions(formData: FormData) {
  const dates = formData.getAll("exceptionDate");
  const kinds = formData.getAll("exceptionKind");
  const starts = formData.getAll("exceptionStart");
  const ends = formData.getAll("exceptionEnd");
  const endsNextDay = formData.getAll("exceptionEndsNextDay");
  const removed = new Set(formData.getAll("removeException").map(String));
  return dates.flatMap((date, index) => {
    if (removed.has(String(index))) return [];
    const startTime = clean(starts[index]);
    const endTime = clean(ends[index]);
    if (typeof date === "string" && !date && !startTime && !endTime) return [];
    return [{
      date: clean(date),
      kind: clean(kinds[index]),
      startTime,
      endTime,
      endsNextDay: endsNextDay[index] === "true",
    }];
  });
}

export function parseAvailabilityWindows(formData: FormData) {
  const weekdays = formData.getAll("availabilityWeekday");
  const starts = formData.getAll("availabilityStart");
  const ends = formData.getAll("availabilityEnd");
  const endsNextDay = formData.getAll("availabilityEndsNextDay");
  const removed = new Set(formData.getAll("removeAvailabilityWindow").map(String));
  return weekdays.flatMap((weekday, index) => {
    if (removed.has(String(index))) return [];
    const startTime = clean(starts[index]);
    const endTime = clean(ends[index]);
    const weekdayText = clean(weekday);
    if (!weekdayText && !startTime && !endTime) return [];
    return [{
      weekday: /^\d$/.test(weekdayText) ? Number(weekdayText) : -1,
      startTime,
      endTime,
      endsNextDay: endsNextDay[index] === "true",
    }];
  });
}

export function validateProfileInput(input: ProfileInput, activeCatalogSlugs: readonly string[]): ProfileValidation {
  const errors: Record<string, string> = {};
  const displayName = clean(input.displayName);
  const city = clean(input.city) || "Limeira";
  const neighborhood = clean(input.neighborhood);
  const bio = clean(input.bio);
  const establishmentName = clean(input.establishmentName);
  const establishmentCity = clean(input.establishmentCity) || city;
  const establishmentNeighborhood = clean(input.establishmentNeighborhood);

  if (!accountModeOf(input)) errors.modes = "Escolha um único modo para continuar.";
  if (displayName.length < 1 || displayName.length > 80) errors.displayName = "Informe um nome de 1 a 80 caracteres.";
  if (city.length > 80) errors.city = "A cidade deve ter até 80 caracteres.";
  if (neighborhood.length < 1 || neighborhood.length > 80) errors.neighborhood = "Informe um bairro de até 80 caracteres.";
  if (bio.length > 160) errors.bio = "A apresentação deve ter até 160 caracteres.";
  if (input.hirer && (establishmentName.length < 1 || establishmentName.length > 100)) {
    errors.establishmentName = "Informe o nome do estabelecimento, com até 100 caracteres.";
  }
  if (establishmentCity.length > 80 || establishmentNeighborhood.length > 80) {
    errors.establishmentLocation = "A localização do estabelecimento ultrapassa 80 caracteres.";
  }
  const addressFields = [
    { cep: input.postalCode, street: input.street, number: input.streetNumber, complement: input.complement, state: input.state, cepError: "postalCode", streetError: "street", numberError: "streetNumber", addressError: "address" },
    { cep: input.establishmentPostalCode, street: input.establishmentStreet, number: input.establishmentStreetNumber, complement: input.establishmentComplement, state: input.establishmentState, cepError: "establishmentPostalCode", streetError: "establishmentStreet", numberError: "establishmentStreetNumber", addressError: "establishmentLocation" },
  ];
  for (const address of addressFields) {
    const cep = clean(address.cep);
    if (address.cep !== undefined && cep && !/^\d{8}$/.test(cep.replace(/\D/g, ""))) {
      errors[address.cepError] = "O CEP deve ter oito números.";
    }
    if (address.street !== undefined && clean(address.street).length > 140) errors[address.streetError] = "A rua deve ter até 140 caracteres.";
    if (address.number !== undefined && clean(address.number).length > 20) errors[address.numberError] = "O número deve ter até 20 caracteres.";
    if (address.complement !== undefined && clean(address.complement).length > 80) errors[address.addressError] = "O complemento deve ter até 80 caracteres.";
    if (address.state !== undefined && clean(address.state) && clean(address.state).length !== 2) errors[address.addressError] = "Informe a UF com duas letras.";
  }

  const activeCatalog = new Set(activeCatalogSlugs);
  const seenFunctions = new Set<string>();
  const functions: NormalizedProfileInput["functions"] = [];
  for (const item of input.functions) {
    const slug = clean(item.slug);
    if (!slug || seenFunctions.has(slug)) {
      errors.functions = "Remova funções vazias ou repetidas.";
      continue;
    }
    seenFunctions.add(slug);
    if (!activeCatalog.has(slug)) errors.functions = "Uma função selecionada não está mais disponível.";
    if (!levels.has(item.level as ExperienceLevel)) errors.functions = "Escolha um nível válido para cada função.";
    else functions.push({ slug, level: item.level as ExperienceLevel });
  }
  if (input.worker && functions.length === 0) errors.functions = "Selecione pelo menos uma função.";

  const windows: NormalizedProfileInput["availabilityWindows"] = [];
  const seenWindows = new Set<string>();
  for (const window of input.availabilityWindows) {
    if (!Number.isInteger(window.weekday) || window.weekday < 0 || window.weekday > 6 ||
      !timePattern.test(window.startTime) || !timePattern.test(window.endTime) || window.startTime === window.endTime ||
      (window.endsNextDay ? window.startTime < window.endTime : window.startTime > window.endTime)) {
      errors.availabilityWindows = "Informe dias e horários válidos; o início precisa ser anterior ao fim.";
      continue;
    }
    const key = `${window.weekday}/${window.startTime}/${window.endTime}`;
    if (seenWindows.has(key)) {
      errors.availabilityWindows = "Remova horários repetidos.";
      continue;
    }
    seenWindows.add(key);
    windows.push(window);
  }
  if (input.worker && windows.length === 0) errors.availabilityWindows = "Informe ao menos um horário semanal.";

  const seenDates = new Set<string>();
  const exceptions: NormalizedProfileInput["availabilityExceptions"] = [];
  for (const exception of input.availabilityExceptions) {
    const startTime = clean(exception.startTime);
    const endTime = clean(exception.endTime);
    if (!validDate(exception.date) || !exceptionKinds.has(exception.kind as AvailabilityExceptionKind) || seenDates.has(exception.date)) {
      errors.availabilityExceptions = "Cada exceção precisa ter uma data válida e única e um tipo permitido.";
      continue;
    }
    const endsNextDay = exception.endsNextDay === true;
    if ((startTime || endTime) && (!timePattern.test(startTime) || !timePattern.test(endTime) || startTime === endTime ||
      (endsNextDay ? startTime < endTime : startTime > endTime))) {
      errors.availabilityExceptions = "O intervalo da exceção precisa ter horários válidos e crescentes.";
      continue;
    }
    if (exception.kind === "disponivel" && (!startTime || !endTime)) {
      errors.availabilityExceptions = "Informe o intervalo quando adicionar disponibilidade em uma exceção.";
      continue;
    }
    seenDates.add(exception.date);
    exceptions.push({
      date: exception.date,
      kind: exception.kind as AvailabilityExceptionKind,
      ...(startTime && endTime ? { startTime, endTime, endsNextDay } : {}),
    });
  }

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      worker: input.worker,
      hirer: input.hirer,
      displayName,
      city,
      neighborhood,
      bio,
      establishmentName,
      establishmentCity,
      establishmentNeighborhood,
      ...(input.postalCode !== undefined ? { postalCode: normalizeCep(clean(input.postalCode)) } : {}),
      ...(input.street !== undefined ? { street: clean(input.street) || null } : {}),
      ...(input.streetNumber !== undefined ? { streetNumber: clean(input.streetNumber) || null } : {}),
      ...(input.complement !== undefined ? { complement: clean(input.complement) || null } : {}),
      ...(input.state !== undefined ? { state: clean(input.state).toUpperCase() || null } : {}),
      ...(input.establishmentPostalCode !== undefined ? { establishmentPostalCode: normalizeCep(clean(input.establishmentPostalCode)) } : {}),
      ...(input.establishmentStreet !== undefined ? { establishmentStreet: clean(input.establishmentStreet) || null } : {}),
      ...(input.establishmentStreetNumber !== undefined ? { establishmentStreetNumber: clean(input.establishmentStreetNumber) || null } : {}),
      ...(input.establishmentComplement !== undefined ? { establishmentComplement: clean(input.establishmentComplement) || null } : {}),
      ...(input.establishmentState !== undefined ? { establishmentState: clean(input.establishmentState).toUpperCase() || null } : {}),
      functions,
      availabilityWindows: windows,
      availabilityExceptions: exceptions,
    },
  };
}

export function buildWorkerHeadline(profile: {
  functions: { name: string; level: string; active: boolean }[];
  availabilityWindows: { weekday: number; startTime: string; endTime: string; endsNextDay?: boolean }[];
  neighborhood: string;
}) {
  const role = profile.functions.find((item) => item.active);
  if (!role) return "";
  const levelNames: Record<ExperienceLevel, string> = {
    iniciante: "iniciante",
    intermediario: "intermediário",
    experiente: "experiente",
  };
  const windows = profile.availabilityWindows;
  const period = windows.length === 0 ? "" : windows.some((item) => item.startTime >= "17:00") ? "noites" :
    windows.some((item) => item.startTime >= "12:00") ? "tardes" : "manhãs";
  return [role.name, levelNames[role.level as ExperienceLevel] ?? role.level, period, profile.neighborhood]
    .filter(Boolean)
    .join(" · ");
}

export function getMissingProfileItems(profile: {
  worker: boolean;
  hirer: boolean;
  profile?: { displayName?: string | null; city?: string | null; neighborhood?: string | null } | null;
  functions?: { active: boolean }[];
  availabilityWindows?: { weekday: number }[];
  establishment?: { name?: string | null } | null;
}) {
  const missing: string[] = [];
  if (!accountModeOf(profile)) missing.push("Escolher um modo");
  if (!clean(profile.profile?.displayName)) missing.push("Informar nome de exibição");
  if (!clean(profile.profile?.city)) missing.push("Informar cidade");
  if (!clean(profile.profile?.neighborhood)) missing.push("Informar bairro");
  if (profile.worker) {
    if (!profile.functions?.some((item) => item.active)) missing.push("Selecionar ao menos uma função");
    if (!profile.availabilityWindows?.length) missing.push("Informar disponibilidade semanal");
  }
  if (profile.hirer && !clean(profile.establishment?.name)) missing.push("Informar estabelecimento");
  return missing;
}
