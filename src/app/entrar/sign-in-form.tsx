"use client";

import { useState } from "react";
import Link from "next/link";
import { Icon } from "../_components/icons";
import type { AccountMode } from "@/domain/login-modes";
import { startGoogleSignIn } from "./actions";
import styles from "./login.module.css";

function GoogleMark() {
  return (
    <svg className={styles.googleMark} viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.7-.4-4H24v7.6h11a9.4 9.4 0 0 1-4.1 6.2v5h6.6c3.9-3.6 6.1-8.7 6.1-14.8Z" />
      <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.6-5c-1.8 1.2-4 1.9-6.9 1.9-5.3 0-9.8-3.6-11.4-8.4h-6.8v5.2A20 20 0 0 0 24 44Z" />
      <path fill="#FBBC05" d="M12.6 27.7a12 12 0 0 1 0-7.4v-5.2H5.8a20 20 0 0 0 0 17.8l6.8-5.2Z" />
      <path fill="#EA4335" d="M24 12c3 0 5.7 1 7.8 3.1l5.8-5.7C34.1 6.1 29.5 4 24 4A20 20 0 0 0 5.8 15.1l6.8 5.2C14.2 15.5 18.7 12 24 12Z" />
    </svg>
  );
}

export function GoogleSignInForm({ available, termsVersion }: { available: boolean; termsVersion?: string }) {
  const [mode, setMode] = useState<AccountMode | null>(null);

  return (
    <form action={startGoogleSignIn} className={styles.signInForm}>
      <fieldset className={styles.modeFieldset} aria-describedby="mode-help">
        <legend className={styles.modeLegend}>Como você quer participar?</legend>
        <div className={styles.modeChoices}>
          <label className={`${styles.modeChoice} ${mode === "worker" ? styles.modeChoiceSelected : ""}`}>
            <span className={styles.modeChoiceText}><Icon name="worker" size={17} /><strong>Quero trabalhar</strong></span>
            <input
              className={styles.modeRadio}
              type="radio"
              name="mode"
              value="worker"
              checked={mode === "worker"}
              onChange={() => setMode("worker")}
              required
            />
          </label>
          <label className={`${styles.modeChoice} ${mode === "hirer" ? styles.modeChoiceSelected : ""}`}>
            <span className={styles.modeChoiceText}><Icon name="hirer" size={17} /><strong>Quero contratar</strong></span>
            <input
              className={styles.modeRadio}
              type="radio"
              name="mode"
              value="hirer"
              checked={mode === "hirer"}
              onChange={() => setMode("hirer")}
            />
          </label>
        </div>
        <p className={styles.modeHelp} id="mode-help">
          Escolha uma opção. Se já tem conta, sua escolha salva continua valendo.
        </p>
      </fieldset>

      {available && termsVersion && <div>
        <label className={styles.termsChoice}><input type="checkbox" name="acceptTerms" value={termsVersion} required />Aceito os termos de uso</label>
        <p className={styles.modeHelp}>Leia os <Link href="/termos">termos de uso</Link> e a <Link href="/privacidade">política de privacidade</Link>.</p>
      </div>}
      {available ? (
        <button className={styles.googleButton} type="submit" disabled={!mode}>
          <span className={styles.googleIcon}><GoogleMark /></span>
          <span>Continuar com Google</span>
          <span className={styles.buttonArrow} aria-hidden="true">→</span>
        </button>
      ) : (
        <p className={styles.googleUnavailable} role="status">O acesso com Google ainda não está configurado neste ambiente.</p>
      )}
    </form>
  );
}
