import { and, asc, eq, inArray, or, isNotNull } from "drizzle-orm";
import { database } from "@/db/client";
import {
  availabilityExceptions,
  availabilityWindows,
  establishments,
  functionCatalog,
  profiles,
  users,
  workerFunctions,
} from "@/db/schema";
import { getMissingProfileItems, validateProfileInput, type ProfileInput } from "@/domain/profile-rules";
import { demoAccountAllowed } from "@/server/demo-policy";

export function profileAccountAllowed(isDemo: boolean) {
  return demoAccountAllowed(isDemo, {
    development: process.env.NODE_ENV === "development",
    enabled: process.env.DEMO_MODE === "true",
    appUrl: process.env.AUTH_URL,
    database: process.env.DATABASE_URL,
  });
}

export async function readProfileForUser(userId: string) {
  const db = database();
  const [user] = await db.select({ worker: users.worker, hirer: users.hirer, accountName: users.name, demo: users.demo })
    .from(users).where(eq(users.id, userId)).limit(1);
  if (!user || !profileAccountAllowed(user.demo)) return null;

  const [profile] = await db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1);
  const [establishment] = await db.select().from(establishments).where(eq(establishments.userId, userId)).limit(1);
  const catalog = await db.select({
    slug: functionCatalog.slug,
    name: functionCatalog.name,
    active: functionCatalog.active,
    sortOrder: functionCatalog.sortOrder,
    level: workerFunctions.level,
    selected: workerFunctions.active,
  }).from(functionCatalog)
    .leftJoin(workerFunctions, and(
      eq(workerFunctions.userId, userId),
      eq(workerFunctions.functionSlug, functionCatalog.slug),
    ))
    .where(or(eq(functionCatalog.active, true), isNotNull(workerFunctions.functionSlug)))
    .orderBy(asc(functionCatalog.sortOrder), asc(functionCatalog.name));
  const storedWindows = await db.select().from(availabilityWindows)
    .where(eq(availabilityWindows.userId, userId))
    .orderBy(asc(availabilityWindows.weekday), asc(availabilityWindows.startsAt));
  const windows = storedWindows.map((item) => ({
    ...item,
    startsAt: item.startsAt.slice(0, 5),
    endsAt: item.endsAt.slice(0, 5),
  }));
  const storedExceptions = await db.select().from(availabilityExceptions)
    .where(eq(availabilityExceptions.userId, userId))
    .orderBy(asc(availabilityExceptions.date));
  const exceptions = storedExceptions.map((item) => ({
    ...item,
    startsAt: item.startsAt?.slice(0, 5) ?? null,
    endsAt: item.endsAt?.slice(0, 5) ?? null,
  }));
  const missing = getMissingProfileItems({
    worker: user.worker,
    hirer: user.hirer,
    profile,
    functions: catalog.filter((item) => item.selected).map((item) => ({ active: item.selected ?? false })),
    availabilityWindows: windows,
    establishment,
  });
  if (!user.demo && (!profile?.postalCode || !profile.street || !profile.streetNumber || !profile.state)) {
    missing.push("Informar endereço completo");
  }
  if (!user.demo && user.hirer && (!establishment?.postalCode || !establishment.street || !establishment.streetNumber || !establishment.state)) {
    missing.push("Informar endereço do estabelecimento");
  }
  return {
    ...user,
    profile: profile ?? null,
    establishment: establishment ?? null,
    functions: catalog.map((item) => ({
      slug: item.slug,
      name: item.name,
      active: item.active,
      sortOrder: item.sortOrder,
      level: item.level ?? "iniciante",
      selected: item.selected ?? false,
    })),
    availabilityWindows: windows,
    availabilityExceptions: exceptions,
    missing,
  };
}

export async function saveProfileForUser(userId: string, input: ProfileInput) {
  const db = database();
  const [owner] = await db.select({ demo: users.demo }).from(users).where(eq(users.id, userId)).limit(1);
  if (!owner || !profileAccountAllowed(owner.demo)) return { ok: false as const, errors: { account: "Esta sessão não pode alterar o perfil." } };
  const activeFunctions = await db.select({ slug: functionCatalog.slug }).from(functionCatalog)
    .where(eq(functionCatalog.active, true));
  const validated = validateProfileInput(input, activeFunctions.map((item) => item.slug));
  if (!validated.ok) return validated;
  const value = validated.value;
  const personalAddress = {
    ...(input.postalCode !== undefined ? { postalCode: value.postalCode ?? null } : {}),
    ...(input.street !== undefined ? { street: value.street ?? null } : {}),
    ...(input.streetNumber !== undefined ? { streetNumber: value.streetNumber ?? null } : {}),
    ...(input.complement !== undefined ? { complement: value.complement ?? null } : {}),
    ...(input.state !== undefined ? { state: value.state ?? null } : {}),
  };
  const establishmentAddress = {
    ...(input.establishmentPostalCode !== undefined ? { postalCode: value.establishmentPostalCode ?? null } : {}),
    ...(input.establishmentStreet !== undefined ? { street: value.establishmentStreet ?? null } : {}),
    ...(input.establishmentStreetNumber !== undefined ? { streetNumber: value.establishmentStreetNumber ?? null } : {}),
    ...(input.establishmentComplement !== undefined ? { complement: value.establishmentComplement ?? null } : {}),
    ...(input.establishmentState !== undefined ? { state: value.establishmentState ?? null } : {}),
  };

  await db.transaction(async (tx) => {
    await tx.update(users).set({ worker: value.worker, hirer: value.hirer }).where(eq(users.id, userId));
    await tx.insert(profiles).values({
      userId,
      createdAt: new Date(),
      displayName: value.displayName,
      city: value.city,
      neighborhood: value.neighborhood,
      ...personalAddress,
      bio: value.bio || null,
    }).onConflictDoUpdate({
      target: profiles.userId,
      set: {
        displayName: value.displayName,
        city: value.city,
        neighborhood: value.neighborhood,
        ...personalAddress,
        bio: value.bio || null,
      },
    });

    if (value.worker) {
      const activeSlugs = activeFunctions.map((item) => item.slug);
      if (activeSlugs.length) {
        await tx.update(workerFunctions).set({ active: false })
          .where(and(eq(workerFunctions.userId, userId), inArray(workerFunctions.functionSlug, activeSlugs)));
      }
      for (const item of value.functions) {
        await tx.insert(workerFunctions).values({
          userId,
          functionSlug: item.slug,
          level: item.level,
          active: true,
        }).onConflictDoUpdate({
          target: [workerFunctions.userId, workerFunctions.functionSlug],
          set: { level: item.level, active: true },
        });
      }
      await tx.delete(availabilityWindows).where(eq(availabilityWindows.userId, userId));
      if (value.availabilityWindows.length) {
        await tx.insert(availabilityWindows).values(value.availabilityWindows.map((item) => ({
          userId,
          weekday: item.weekday,
          startsAt: item.startTime,
          endsAt: item.endTime,
          endsNextDay: item.endsNextDay,
        })));
      }
      await tx.delete(availabilityExceptions).where(eq(availabilityExceptions.userId, userId));
      if (value.availabilityExceptions.length) {
        await tx.insert(availabilityExceptions).values(value.availabilityExceptions.map((item) => ({
          userId,
          date: item.date,
          kind: item.kind,
          startsAt: item.startTime ?? null,
          endsAt: item.endTime ?? null,
          endsNextDay: item.endsNextDay ?? false,
        })));
      }
    }

    if (value.hirer) {
      await tx.insert(establishments).values({
        userId,
        name: value.establishmentName,
        city: value.establishmentCity,
        neighborhood: value.establishmentNeighborhood || null,
        ...establishmentAddress,
      }).onConflictDoUpdate({
        target: establishments.userId,
        set: {
          name: value.establishmentName,
          city: value.establishmentCity,
          neighborhood: value.establishmentNeighborhood || null,
          ...establishmentAddress,
        },
      });
    }
  });

  return { ok: true as const };
}
