import { savePhoneConsentAction } from "./actions";
import styles from "./phone-consent.module.css";
import { getPhoneConsentView, type PhoneConsentContext } from "@/server/contact-phone";

const resultCopy: Record<string, string> = {
  shared: "Autorização registrada para este contexto. A contraparte pode ver o número enquanto o contexto continuar válido e sem bloqueio.",
  revoked: "Autorização revogada. O número deixa de aparecer em novas consultas deste contexto.",
  invalid_phone: "Informe um número brasileiro válido, com DDD.",
  phone_required: "Informe o número que deseja guardar antes de salvar a preferência.",
  ineligible: "Telefone só pode ser compartilhado em conversa aceita e aberta ou compromisso confirmado.",
  blocked: "Este contexto não permite compartilhar telefone porque existe um bloqueio entre as contas.",
  storage_unavailable: "O armazenamento protegido do telefone não está disponível. Nenhum número foi exibido.",
  forbidden: "Esta conta não pode alterar o telefone neste contexto.",
  invalid_context: "Este contexto não está disponível para compartilhamento de telefone.",
};

export async function PhoneConsentPanel({
  viewerId,
  context,
  phoneStatus,
  phoneContext,
}: {
  viewerId: string;
  context: PhoneConsentContext;
  phoneStatus?: string;
  phoneContext?: string;
}) {
  const view = await getPhoneConsentView(viewerId, context);
  if (!view) return null;
  const showResult = phoneContext === `${context.kind}-${context.id}` ? resultCopy[phoneStatus ?? ""] : undefined;
  const heading = context.kind === "conversation" ? "Telefone nesta conversa" : "Telefone neste compromisso";

  return <section className={styles.panel} aria-label={heading}>
    <header>
      <h2>{heading}</h2>
      <p>Compartilhar telefone é opcional e separado das mensagens e do compromisso. A autorização fica restrita a este contexto e pode ser revogada.</p>
    </header>
    {showResult && <p className={styles.feedback} role="status" aria-live="polite">{showResult}</p>}
    {view.blocked && <p className={styles.notice} role="status">O telefone não está disponível neste contexto.</p>}
    {!view.blocked && <>
      <div className={styles.side}>
        <h3>Seu contato</h3>
        {view.owner.phoneExists
        ? <p className={styles.savedNumber}>Seu telefone está guardado de forma cifrada{view.owner.maskedPhone ? ` (${view.owner.maskedPhone})` : ""}.</p>
        : <p className={styles.notice}>Nenhum telefone foi cadastrado nesta conta.</p>}
        {!view.owner.storageAvailable && <p className={styles.error} role="alert">A chave de proteção local não permite abrir o telefone guardado. Você ainda pode revogar a autorização, mas não deve compartilhar até corrigir a configuração.</p>}
        <form className={styles.form} action={savePhoneConsentAction}>
        <input type="hidden" name="contextKind" value={context.kind} />
        <input type="hidden" name="contextId" value={context.id} />
        <label className={styles.fieldLabel} htmlFor={`contact-phone-${context.kind}-${context.id}`}>
          {view.owner.phoneExists ? "Atualizar meu telefone (opcional)" : "Meu telefone"}
        </label>
        <input
          className={styles.phoneInput}
          id={`contact-phone-${context.kind}-${context.id}`}
          type="tel"
          name="phone"
          inputMode="tel"
          autoComplete="tel"
          maxLength={24}
          aria-describedby={`phone-help-${context.kind}-${context.id}`}
          placeholder="Ex.: (19) 99999-9999"
        />
        <p className={styles.help} id={`phone-help-${context.kind}-${context.id}`}>
          A plataforma ainda não confirma o número por código nesta etapa. Ao compartilhar, você declara que este é o seu contato.
        </p>
        <label className={styles.consent}>
          <input type="checkbox" name="sharePhone" defaultChecked={view.owner.shared} />
          <span>Autorizo a outra parte a ver meu telefone neste {context.kind === "conversation" ? "contexto de conversa" : "compromisso"}.</span>
        </label>
        <button className={styles.save} type="submit">Salvar preferência de contato</button>
        </form>
      </div>
      <div className={styles.side}>
      <h3>Contato da outra parte</h3>
      {view.counterpart.shared && view.counterpart.phone
      ? <div className={styles.revealed}>
        <p>Telefone autorizado pela outra parte neste contexto:</p>
        <strong dir="ltr">{view.counterpart.phone}</strong>
        <p>Este compartilhamento não inicia uma chamada nem envia mensagem.</p>
      </div>
      : <p className={styles.notice}>{view.counterpart.storageAvailable === false
        ? "O telefone não pode ser exibido neste ambiente de forma protegida."
        : "A outra parte ainda não autorizou a exibição do telefone neste contexto."}</p>}
      </div>
    </>}
  </section>;
}
