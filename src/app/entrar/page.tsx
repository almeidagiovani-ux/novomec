import { privatePageMetadata } from "@/app/_lib/seo-metadata";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { configuredAuthOrigin, googleConfigured } from "@/auth";
import { authRequestMatchesOrigin } from "@/domain/auth-origin";
import { Icon } from "../_components/icons";
import { GoogleSignInForm } from "./sign-in-form";
import styles from "./login.module.css";

export const metadata = privatePageMetadata;

const authErrors: Record<string, string> = {
  AccessDenied: "O acesso foi cancelado ou não autorizado. Você pode tentar novamente.",
  ChooseMode: "Escolha uma opção para continuar: Quero trabalhar ou Quero contratar.",
  Configuration: "O login não conseguiu validar esta tentativa. Tente novamente; se o problema persistir, a configuração do servidor precisa ser revisada.",
  GoogleUnavailable: "O acesso com Google ainda não está configurado neste ambiente.",
  OAuthAccountNotLinked: "Esta conta Google já está vinculada a outro acesso. Entre com a mesma conta usada antes.",
  OAuthCallbackError: "Não foi possível concluir a entrada com o Google. Tente mais uma vez.",
  OAuthSignin: "Não foi possível iniciar a entrada com o Google. Tente novamente.",
};

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const origin = configuredAuthOrigin();
  if (origin && !authRequestMatchesOrigin(await headers(), origin)) {
    redirect(new URL("/entrar", origin).toString());
  }

  const google = googleConfigured();
  const { error } = await searchParams;
  const authError = error ? authErrors[error] ?? "Não foi possível entrar. Tente novamente." : null;

  return (
    <div className={styles.loginPage}>
      <section className={styles.authCard} aria-labelledby="auth-title">
        <div className={styles.cardHeader}>
          <span className={styles.cardIcon} aria-hidden="true"><Icon name="work" size={19} /></span>
          <span className={styles.cardKicker}>Freela Limeira</span>
        </div>
        <h1 id="auth-title">Entre ou crie seu perfil</h1>
        <p className={styles.cardIntro}>Escolha como quer participar e continue com sua conta Google.</p>

        {authError && <p className={styles.authError} role="alert">{authError}</p>}

        <div className={styles.loginDivider}><span>Entrar com Google</span></div>
        <GoogleSignInForm available={google} />
        <Link className={styles.homeLink} href="/#inicio">Voltar para a página inicial</Link>
      </section>
    </div>
  );
}
