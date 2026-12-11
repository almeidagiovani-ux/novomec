import NextAuth, { AuthError } from "next-auth";
import Google from "next-auth/providers/google";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { database } from "@/db/client";
import { accounts, sessions, users } from "@/db/schema";
import { decodeLoginModes, loginModesCookie } from "@/domain/login-modes";
import { parseAuthOrigin } from "@/domain/auth-origin";
import { isGoogleProfileAllowed, parseGoogleAllowedEmails } from "@/domain/google-allowlist";

export const configuredAuthOrigin = () => parseAuthOrigin(process.env.AUTH_URL);
function googleLoginConfiguration() {
  const origin = configuredAuthOrigin();
  const isDevelopment = process.env.NODE_ENV === "development";
  if (!origin || (origin.protocol !== "https:" && !isDevelopment) ||
    !process.env.AUTH_SECRET?.trim() || !process.env.AUTH_GOOGLE_ID?.trim() || !process.env.AUTH_GOOGLE_SECRET?.trim()) return null;

  const value = process.env.AUTH_GOOGLE_ALLOWED_EMAILS;
  const allowedEmails = parseGoogleAllowedEmails(value);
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
    async createUser(user: Parameters<NonNullable<typeof createUser>>[0]) {
      const modes = await selectedLoginModes();
      if (!createUser || !modes) throw new Error("Account mode is required to create a user.");
      return createUser({ ...user, ...modes });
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
        if (google.allowedEmails && !isGoogleProfileAllowed(profile, account.providerAccountId, google.allowedEmails)) return false;
        return Boolean(await selectedLoginModes());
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
      },
    },
  };
});
