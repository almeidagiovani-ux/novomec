"use server";

import { AuthError } from "next-auth";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { configuredAuthOrigin, googleConfigured, signIn } from "@/auth";
import { authRequestMatchesOrigin } from "@/domain/auth-origin";
import { encodeLoginMode, loginModesCookie, readAccountMode } from "@/domain/login-modes";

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
    redirect("/entrar?error=OAuthSignin");
  }
}
