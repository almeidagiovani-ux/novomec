import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { PolicyPage } from "@/app/_components/policy-page";
import { deleteOwnAccount } from "./actions";
import styles from "../perfil/profile.module.css";

export default async function DeleteAccountPage({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  if (!(await auth())?.user?.id) redirect("/entrar");
  const { erro } = await searchParams;
  return <PolicyPage title="Excluir minha conta" showStatus={false}>
    <p>Esta ação é permanente. Sua foto e seus dados de perfil serão removidos e você sairá de todos os aparelhos. Vagas abertas serão canceladas. As outras pessoas continuarão com o histórico de turnos e conversas, identificado como Conta excluída e sem o texto das suas mensagens.</p>
    <p>Se quiser guardar uma cópia, <Link href="/api/conta/dados" prefetch={false} download>baixe seus dados antes de excluir</Link>.</p>
    {erro && <p role="alert">{erro === "confirmar" ? "Digite EXCLUIR para confirmar." : "Não foi possível excluir esta conta."}</p>}
    <form action={deleteOwnAccount} className={styles.photoForm}>
      <label className={styles.field}>Digite EXCLUIR para confirmar <input name="confirm" autoComplete="off" required /></label>
      <button className={styles.secondaryButton} type="submit">Excluir minha conta definitivamente</button>
      <Link href="/conta/perfil">Voltar ao perfil</Link>
    </form>
  </PolicyPage>;
}
