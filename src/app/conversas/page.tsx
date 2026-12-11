import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { listConversationsForParticipant } from "@/server/conversations";
import styles from "./conversation.module.css";

function statusText(status: "solicitada" | "aceita" | "recusada" | "encerrada", isRequester: boolean) {
  if (status === "solicitada") return isRequester ? "Aguardando resposta da outra parte" : "Responda à solicitação";
  if (status === "aceita") return "Conversa aceita · mensagens disponíveis";
  if (status === "recusada") return "Solicitação recusada";
  return "Conversa encerrada · histórico preservado";
}

export default async function ConversationsInboxPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/entrar");
  const items = await listConversationsForParticipant(session.user.id);

  return <section className={styles.page}>
    <nav className={styles.pageNav} aria-label="Navegação da caixa de conversas">
      <Link className={styles.back} href="/conta">← Minha conta</Link>
    </nav>
    <header className={styles.inboxHeader}>
      <p className={styles.eyebrow}>Mensagens privadas às partes da candidatura</p>
      <h1>Conversas</h1>
      <p>Solicitações e mensagens ficam separadas do interesse e do compromisso. Telefone e WhatsApp não são compartilhados por esta tela.</p>
    </header>
    {items.length ? <ol className={styles.inboxList}>
      {items.map((item) => {
        const requester = item.requesterSide === item.side;
        return <li key={item.id}>
          <article className={styles.inboxCard}>
            <div className={styles.inboxCardTop}>
              <span className={styles.status}>{statusText(item.status, requester)}</span>
              <time dateTime={item.updatedAt.toISOString()}>{new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "medium", timeStyle: "short" }).format(item.updatedAt)}</time>
            </div>
            <h2>{item.vacancyTitle}</h2>
            <p>{item.establishmentName} · {item.functionName}</p>
            <p>Outra parte: <strong>{item.counterpart}</strong></p>
            <Link className={styles.primary} href={`/conversas/${item.id}`}>{item.status === "solicitada" && !requester ? "Responder à solicitação" : item.status === "aceita" ? "Abrir conversa" : "Ver histórico"}</Link>
          </article>
        </li>;
      })}
    </ol> : <div className={styles.emptyInbox}>
      <h2>Nenhuma conversa por enquanto</h2>
      <p>Quando uma das partes solicitar uma conversa dentro de uma candidatura e a outra aceitar, ela aparecerá aqui.</p>
      <Link className={styles.primary} href="/conta">Voltar à conta</Link>
    </div>}
  </section>;
}
