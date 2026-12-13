import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { PolicyPage } from "@/app/_components/policy-page";
import { privatePageMetadata } from "@/app/_lib/seo-metadata";
import { abuseKinds, abuseReasons, isRecordId } from "@/domain/abuse";
import { submitAbuseReport } from "./actions";
import styles from "@/app/admin/moderation.module.css";

export const metadata = privatePageMetadata;

export default async function ReportAbusePage({ searchParams }: { searchParams: Promise<{ tipo?: string; id?: string; estado?: string }> }) {
  if (!(await auth())?.user?.id) redirect("/entrar");
  const { tipo, id, estado } = await searchParams;
  const valid = typeof tipo === "string" && Object.hasOwn(abuseKinds, tipo) && typeof id === "string" && isRecordId(id);
  return <PolicyPage title="Denunciar" showStatus={false}>
    {estado === "enviado" ? <p role="status">Denúncia enviada para análise.</p> : estado || !valid ?
      <p role="alert">Não foi possível enviar esta denúncia. Volte ao conteúdo para conferir se ele ainda está disponível. Uma denúncia aberta não precisa ser enviada novamente.</p> :
      <form action={submitAbuseReport} className={styles.form}>
        <input type="hidden" name="kind" value={tipo} /><input type="hidden" name="id" value={id} />
        <label>Motivo
          <select name="reason" required defaultValue=""><option value="" disabled>Selecione</option>
            {Object.entries(abuseReasons).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label>Detalhes (opcional)<textarea name="details" rows={4} maxLength={500} /></label>
        {tipo === "conversa" && <label><span><input type="checkbox" name="attach" /> Anexar as três mensagens mais recentes, com até 500 caracteres de cada</span></label>}
        <p>O conteúdo enviado é analisado pela moderação. Evite incluir telefone, endereço ou outros dados que não sejam necessários.</p>
        <button type="submit">Enviar denúncia</button>
      </form>}
    <Link href="/conta">Minha conta</Link>
  </PolicyPage>;
}
