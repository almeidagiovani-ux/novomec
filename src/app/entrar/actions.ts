"use server";

import { AuthError } from "next-auth";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { configuredAuthOrigin, googleConfigured, signIn } from "@/auth";
import { authRequestMatchesOrigin } from "@/domain/auth-origin";
import { encodeLoginMode, loginModesCookie, readAccountMode } from "@/domain/login-modes";
import { legalDocumentsPublished, TERMS_VERSION, termsCookie } from "@/domain/legal";

export async function startGoogleSignIn(formData: FormData) {
  const mode = readAccountMode(formData);
  if (!mode) {
    (await cookies()).delete(loginModesCookie);
    redirect("/entrar?error=ChooseMode");
  }
  if (!googleConfigured()) redirect("/entrar?error=GoogleUnavailable");
  const origin = configuredAuthOrigin();
  if (!origin || !authRequestMatchesOrigin(await headers(), origin)) redirect("/entrar?error=GoogleUnavailable");

  const cookieStore = await cookies();
  if (legalDocumentsPublished(process.env)) {
    if (formData.getAll("acceptTerms").length !== 1 || formData.get("acceptTerms") !== TERMS_VERSION) {
      cookieStore.delete(termsCookie);
      redirect("/entrar?error=AcceptTerms");
    }
    cookieStore.set(termsCookie, TERMS_VERSION, { httpOnly: true, sameSite: "lax", secure: origin.protocol === "https:", maxAge: 600, path: "/" });
  }
  cookieStore.set(loginModesCookie, encodeLoginMode(mode), {
    httpOnly: true,
    sameSite: "lax",
    secure: origin.protocol === "https:",
    maxAge: 10 * 60,
    path: "/",
  });

  try {
    await signIn("google", { redirectTo: "/conta" });
  } catch (error) {
    if (!(error instanceof AuthError)) throw error;
    cookieStore.delete(loginModesCookie);
    cookieStore.delete(termsCookie);
    redirect("/entrar?error=OAuthSignin");
  }
}
