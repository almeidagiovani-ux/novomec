"use client";

import { useRef, useState } from "react";
import styles from "./support.module.css";

export function CopyPix({ payload }: { payload: string }) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [feedback, setFeedback] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(payload);
      setFeedback("Código Pix copiado.");
    } catch {
      field.current?.focus();
      field.current?.select();
      setFeedback("O navegador não copiou automaticamente. Copie o código selecionado.");
    }
  }

  return <div className={styles.copy}>
    <label htmlFor="pix-payload">Pix Copia e Cola</label>
    <textarea ref={field} id="pix-payload" value={payload} rows={3} readOnly spellCheck={false} />
    <button type="button" onClick={copy}>Copiar código Pix</button>
    <p role="status">{feedback}</p>
  </div>;
}
