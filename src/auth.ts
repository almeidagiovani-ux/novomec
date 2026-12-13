import NextAuth, { AuthError } from "next-auth";
import Google from "next-auth/providers/google";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { database } from "@/db/client";
import { accounts, sessions, termsAcceptances, users } from "@/db/schema";
import { decodeLoginModes, loginModesCookie } from "@/domain/login-modes";
import { parseAuthOrigin } from "@/domain/auth-origin";
import { isGoogleProfileAllowed, isVerifiedGoogleProfile, parseGoogleAllowedEmails } from "@/domain/google-allowlist";
import { legalDocumentsPublished, TERMS_VERSION, termsCookie } from "@/domain/legal";

export const configuredAuthOrigin = () => parseAuthOrigin(process.env.AUTH_URL);
function googleLoginConfiguration() {
  const origin = configuredAuthOrigin();
  const isDevelopment = process.env.NODE_ENV === "development";
  if (!origin || (origin.protocol !== "https:" && !isDevelopment) ||
    !process.env.AUTH_SECRET?.trim() || !process.env.AUTH_GOOGLE_ID?.trim() || !process.env.AUTH_GOOGLE_SECRET?.trim()) return null;

  const value = process.env.AUTH_GOOGLE_ALLOWED_EMAILS;
  const allowedEmails = parseGoogleAllowedEmails(value);
  if (process.env.PUBLIC_SIGNUPS === "true" && legalDocumentsPublished(process.env)) return { allowedEmails: null };
  if (!allowedEmails && (!isDevelopment || value?.trim())) return null;
  return { allowedEmails };
}
export const googleConfigured = () => googleLoginConfiguration() !== null;
export const sessionCookie = "authjs.session-token";
export const sessionDuration = 7 * 24 * 60 * 60;

async function selectedLoginModes() {
  return decodeLoginModes((await cookies()).get(loginModesCookie)?.value);
}

function authAdapter() {
  const adapter = DrizzleAdapter(database(), {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions,
  });
  const createUser = adapter.createUser;
  return {
    ...adapter,
    async getSessionAndUser(token: string) {
      const result = await adapter.getSessionAndUser?.(token);
      if (!result) return null;
      const [status] = await database().select({ suspendedAt: users.suspendedAt, deletedAt: users.deletedAt })
        .from(users).where(eq(users.id, result.user.id));
      return status && !status.suspendedAt && !status.deletedAt ? result : null;
    },
    async createUser(user: Parameters<NonNullable<typeof createUser>>[0]) {
      const modes = await selectedLoginModes();
      if (!createUser || !modes) throw new Error("Account mode is required to create a user.");
      if (!legalDocumentsPublished(process.env)) return createUser({ ...user, ...modes });
      if ((await cookies()).get(termsCookie)?.value !== TERMS_VERSION) throw new Error("Terms acceptance is required.");
      return database().transaction(async (tx) => {
        const [created] = await tx.insert(users).values({ ...user, ...modes }).returning();
        if (!created) throw new Error("Account could not be created.");
        await tx.insert(termsAcceptances).values({ userId: created.id, version: TERMS_VERSION });
        return { ...created, email: user.email };
      });
    },
  };
}

export const { handlers, auth, signIn, signOut } = NextAuth(() => {
  const google = googleLoginConfiguration();
  return {
    secret: process.env.AUTH_SECRET,
    useSecureCookies: configuredAuthOrigin()?.protocol === "https:",
    debug: false,
    logger: {
      error(error) {
        console.error("[auth]", error instanceof AuthError ? error.type : "UnexpectedError");
      },
    },
    adapter: authAdapter(),
    providers: google ? [Google({ checks: ["pkce", "state"], account: () => ({}) })] : [],
    session: { strategy: "database", maxAge: sessionDuration },
    trustHost: true,
    pages: { signIn: "/entrar", error: "/entrar" },
    callbacks: {
      async signIn({ account, profile }) {
        if (!google || account?.provider !== "google" || account.type !== "oidc") return false;
        // Auth.js runs this before linking an OAuth account or issuing a database session.
        if (!isVerifiedGoogleProfile(profile, account.providerAccountId)) return false;
        if (google.allowedEmails && !isGoogleProfileAllowed(profile, account.providerAccountId, google.allowedEmails)) return false;
        if (!await selectedLoginModes()) return false;
        const published = legalDocumentsPublished(process.env);
        if (published && (await cookies()).get(termsCookie)?.value !== TERMS_VERSION) return false;
        const db = database();
        const [existing] = await db.select({ id: users.id, suspendedAt: users.suspendedAt, deletedAt: users.deletedAt })
          .from(accounts).innerJoin(users, eq(users.id, accounts.userId))
          .where(and(eq(accounts.provider, "google"), eq(accounts.providerAccountId, account.providerAccountId))).limit(1);
        if (existing?.suspendedAt || existing?.deletedAt) return false;
        if (published && existing) {
          await db.insert(termsAcceptances).values({ userId: existing.id, version: TERMS_VERSION }).onConflictDoNothing();
        }
        return true;
      },
      session({ session, user }) {
        session.user.id = user.id;
        return session;
      },
    },
    events: {
      async signIn({ account, user }) {
        if (account?.provider !== "google" || !user.id) return;
        const cookieStore = await cookies();
        const modes = decodeLoginModes(cookieStore.get(loginModesCookie)?.value);
        if (!modes) return;
        // Only older accounts that have yet to choose a mode are initialized here.
        await database().update(users).set(modes)
          .where(and(eq(users.id, user.id), eq(users.worker, false), eq(users.hirer, false)));
        cookieStore.delete(loginModesCookie);
        cookieStore.delete(termsCookie);
      },
    },
  };
});
