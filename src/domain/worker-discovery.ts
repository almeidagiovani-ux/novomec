export type WeeklyAvailability = {
  weekday: number;
  startsAt: string;
  endsAt: string;
  endsNextDay: boolean;
};

export type DatedAvailabilityException = {
  date: string;
  kind: "disponivel" | "indisponivel";
  startsAt: string | null;
  endsAt: string | null;
  endsNextDay: boolean;
};

export type RequestedShift = { date: string; startsAt: string; endsAt: string };

const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function dayOrdinal(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const timestamp = Date.parse(`${date}T00:00:00.000Z`);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== date) return null;
  return Math.floor(timestamp / 86_400_000);
}

function minuteOfDay(value: string) {
  if (!timePattern.test(value)) return null;
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function intervalForDay(date: string, startsAt: string, endsAt: string, endsNextDay: boolean) {
  const day = dayOrdinal(date);
  const start = minuteOfDay(startsAt);
  const end = minuteOfDay(endsAt);
  if (day === null || start === null || end === null || start === end) return null;
  const crossesMidnight = endsNextDay || end < start;
  if (endsNextDay && end >= start) return null;
  const absoluteStart = day * 1440 + start;
  return [absoluteStart, day * 1440 + end + (crossesMidnight ? 1440 : 0)] as const;
}

function overlaps(a: readonly [number, number], b: readonly [number, number]) {
  return a[0] < b[1] && b[0] < a[1];
}

function covers(container: readonly [number, number], item: readonly [number, number]) {
  return container[0] <= item[0] && container[1] >= item[1];
}

function weekdayAt(ordinal: number) {
  return ((ordinal + 4) % 7 + 7) % 7; // 1970-01-01 was Thursday (4).
}

export function isAvailableForShift(
  shift: RequestedShift,
  weekly: readonly WeeklyAvailability[],
  exceptions: readonly DatedAvailabilityException[],
) {
  const requested = intervalForDay(shift.date, shift.startsAt, shift.endsAt, false);
  const date = dayOrdinal(shift.date);
  if (!requested || date === null) return false;

  let weeklyMatch = false;
  const lastDay = Math.floor((requested[1] - 1) / 1440);
  for (let candidateStartDay = date - 1; candidateStartDay <= lastDay; candidateStartDay += 1) {
    const weekday = weekdayAt(candidateStartDay);
    for (const window of weekly) {
      if (window.weekday !== weekday) continue;
      const interval = intervalForDay(
        new Date(candidateStartDay * 86_400_000).toISOString().slice(0, 10),
        window.startsAt,
        window.endsAt,
        window.endsNextDay,
      );
      if (interval && covers(interval, requested)) weeklyMatch = true;
    }
  }

  let exceptionAvailabilityMatch = false;
  const lastDate = lastDay;
  for (let exceptionDay = date - 1; exceptionDay <= lastDate; exceptionDay += 1) {
    const exceptionDate = new Date(exceptionDay * 86_400_000).toISOString().slice(0, 10);
    const exception = exceptions.find((item) => item.date === exceptionDate);
    if (!exception) continue;
    if (exception.kind === "indisponivel") {
      const unavailable = exception.startsAt && exception.endsAt
        ? intervalForDay(exception.date, exception.startsAt, exception.endsAt, exception.endsNextDay)
        : [exceptionDay * 1440, (exceptionDay + 1) * 1440] as const;
      if (unavailable && overlaps(unavailable, requested)) return false;
    } else if (exception.startsAt && exception.endsAt) {
      const available = intervalForDay(exception.date, exception.startsAt, exception.endsAt, exception.endsNextDay);
      if (available && covers(available, requested)) exceptionAvailabilityMatch = true;
    }
  }
  return weeklyMatch || exceptionAvailabilityMatch;
}

export type ExposureCandidate = { userId: string; createdAt: Date | null };
export type ExposureResult<T> = { candidate: T; reservedExposure: boolean };

/**
 * After each four ordinary results, reserve the next slot for the most recently
 * created compatible profile. Null timestamps belong to the ordinary queue so
 * legacy rows are never falsely labelled as newly registered.
 */
export function reserveRecentProfileExposure<T extends ExposureCandidate>(items: readonly T[], every = 5) {
  const ordinary = items.filter((item) => !item.createdAt);
  const recent = items.filter((item) => item.createdAt).sort((a, b) =>
    (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0) || a.userId.localeCompare(b.userId));
  const result: ExposureResult<T>[] = [];
  let ordinaryIndex = 0;
  let recentIndex = 0;
  while (result.length < items.length) {
    const shouldReserve = (result.length + 1) % every === 0 && recentIndex < recent.length;
    if (shouldReserve) {
      result.push({ candidate: recent[recentIndex]!, reservedExposure: true });
      recentIndex += 1;
    } else if (ordinaryIndex < ordinary.length) {
      result.push({ candidate: ordinary[ordinaryIndex]!, reservedExposure: false });
      ordinaryIndex += 1;
    } else if (recentIndex < recent.length) {
      result.push({ candidate: recent[recentIndex]!, reservedExposure: false });
      recentIndex += 1;
    }
  }
  return result;
}

export function parseRequestedShift(filters: { date?: string; startsAt?: string; endsAt?: string }) {
  const hasAny = Boolean(filters.date || filters.startsAt || filters.endsAt);
  if (!hasAny) return { requested: null, incomplete: false };
  if (!filters.date || !filters.startsAt || !filters.endsAt ||
    dayOrdinal(filters.date) === null || !timePattern.test(filters.startsAt) || !timePattern.test(filters.endsAt) ||
    filters.startsAt === filters.endsAt) {
    return { requested: null, incomplete: true };
  }
  return {
    requested: { date: filters.date, startsAt: filters.startsAt, endsAt: filters.endsAt } as RequestedShift,
    incomplete: false,
  };
}
