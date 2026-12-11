import { sql } from "drizzle-orm";
import type { database } from "@/db/client";
import { vacancyActionLimits } from "@/db/schema";

type Transaction = Parameters<Parameters<ReturnType<typeof database>["transaction"]>[0]>[0];
type Action = typeof vacancyActionLimits.$inferInsert.action;

function setting(raw: string | undefined, fallback: number, max: number): number {
  if (raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  if (!/^[1-9]\d*$/.test(raw) || !Number.isSafeInteger(value) || value > max) {
    throw new Error("Invalid vacancy action rate limit configuration");
  }
  return value;
}

export async function consumeVacancyAction(tx: Transaction, userId: string, action: Action): Promise<boolean> {
  const publishing = action === "publish_vacancy";
  const limit = publishing
    ? setting(process.env.VACANCY_PUBLISH_RATE_LIMIT, 5, 1000)
    : setting(process.env.VACANCY_INTEREST_RATE_LIMIT, 20, 1000);
  const seconds = publishing
    ? setting(process.env.VACANCY_PUBLISH_WINDOW_SECONDS, 600, 86_400)
    : setting(process.env.VACANCY_INTEREST_WINDOW_SECONDS, 60, 86_400);
  const expired = sql`${vacancyActionLimits.windowEndsAt} <= statement_timestamp()`;
  const windowEndsAt = sql`statement_timestamp() + (${seconds}::integer * interval '1 second')`;

  const [consumed] = await tx.insert(vacancyActionLimits)
    .values({ userId, action, windowEndsAt, used: 1 })
    .onConflictDoUpdate({
      target: [vacancyActionLimits.userId, vacancyActionLimits.action],
      set: {
        windowEndsAt: sql`case when ${expired} then excluded.window_ends_at else ${vacancyActionLimits.windowEndsAt} end`,
        used: sql`case when ${expired} then 1 else ${vacancyActionLimits.used} + 1 end`,
      },
      setWhere: sql`${expired} or ${vacancyActionLimits.used} < ${limit}`,
    })
    .returning({ used: vacancyActionLimits.used });
  return Boolean(consumed);
}
