import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { acceptConversationAction, blockConversationParticipantAction, closeConversationAction, refuseConversationAction } from "@/app/conversas/actions";
import { MessageComposer } from "../message-composer";
import { PhoneConsentPanel } from "@/app/contact-phone/phone-consent-panel";
import { getConversationForParticipant, getMessagesForParticipant } from "@/server/conversations";
import styles from "../conversation.module.css";

const statusLabels = {
  solicitada: "Aguardando resposta",
  aceita: "Aceita pelas duas partes",
  recusada: "Solicitação recusada",
  encerrada: "Conversa encerrada",
} as const;

const eventLabels = {
  solicitada: "Solicitação registrada",
  aceita: "Contraparte aceitou a conversa",
  recusada: "Contraparte recusou a solicitação",
  encerrada: "Participante encerrou a conversa",
} as const;

function formatTimestamp(value: Date) {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(value);
}

export default async function ConversationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ solicitada?: string; aceitar?: string; recusar?: string; encerrar?: string; bloqueado?: string; erro?: string; before?: string; phoneStatus?: string; phoneContext?: string }>;
}) {
  const [{ id }, query, session] = await Promise.all([params, searchParams, auth()]);
  if (!session?.user?.id) redirect("/entrar");
  const conversation = await getConversationForParticipant(session.user.id, id);
  if (!conversation) notFound();
  const messages = await getMessagesForParticipant(session.user.id, id, query.before);
  if (!messages) notFound();

  const requester = conversation.requesterSide === conversation.side;
  const canRespond = conversation.status === "solicitada" && !requester;
  const counterpart = conversation.side === "contratante" ? conversation.workerDisplayName : conversation.establishmentName;
  const pageStatus = conversation.status === "solicitada"
    ? requester ? "Aguardando resposta da outra parte" : "Responda à solicitação"
    : statusLabels[conversation.status];

  return <section className={styles.page}>
    <nav className={styles.pageNav} aria-label="Navegação da conversa">
      <Link className={styles.back} href={conversation.side === "trabalhador" ? "/vagas/interesses" : "/compromissos"}>← Voltar à área da conta</Link>
      <Link className={styles.inboxLink} href="/conversas">Caixa de conversas</Link>
    </nav>
    <article className={styles.card}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Conversa ligada a uma candidatura</p>
        <span className={styles.status} role="status">{pageStatus}</span>
        <h1>{conversation.vacancyTitle}</h1>
        <p className={styles.context}>{conversation.establishmentName} · {conversation.functionName}</p>
        <p className={styles.counterpart}>Outra parte: <strong>{counterpart}</strong></p>
      </header>

      <section className={styles.notice} aria-labelledby="conversation-separation-title">
        <h2 id="conversation-separation-title">Conversa e compromisso são coisas separadas</h2>
        <p>Demonstrar interesse, ser selecionado ou aceitar um compromisso não autoriza esta conversa. Só a solicitação aceita pela contraparte registra consentimento para conversar.</p>
        <p>Mensagens internas só ficam disponíveis após o aceite explícito e enquanto nenhum participante tiver bloqueado o envio. Telefone e WhatsApp seguem em fluxos separados.</p>
      </section>

      {query.solicitada === "1" && <p className={styles.success} role="status">Pedido registrado. A conversa só será aceita se a outra parte confirmar.</p>}
      {(query.aceitar === "1" || query.recusar === "1" || query.encerrar === "1") && <p className={styles.success} role="status">Estado da conversa atualizado e registrado no histórico.</p>}
      {query.erro === "transicao" && <p className={styles.error} role="alert">Não foi possível atualizar a conversa. Ela pode ter recebido outra resposta ou sua conta não participa deste registro. Confira o estado atual.</p>}
      {query.erro === "bloqueio" && <p className={styles.error} role="alert">Não foi possível bloquear o envio. Confira se você participa de uma conversa aceita.</p>}
      {query.bloqueado === "1" && <p className={styles.success} role="status">O envio foi bloqueado para esta dupla. O histórico anterior continua disponível.</p>}

      <section className={styles.actions} aria-label="Ações da conversa">
        {canRespond && <>
          <p>A outra parte solicitou esta conversa. Escolha explicitamente se aceita ou recusa.</p>
          <div className={styles.buttons}>
            <form action={acceptConversationAction}>
              <input type="hidden" name="conversationId" value={conversation.id} />
              <button className={styles.primary} type="submit">Aceitar conversa</button>
            </form>
            <form action={refuseConversationAction}>
              <input type="hidden" name="conversationId" value={conversation.id} />
              <button className={styles.secondary} type="submit">Recusar</button>
            </form>
          </div>
        </>}
        {conversation.status === "solicitada" && requester && <p>A solicitação enviada está aguardando a resposta da contraparte. Ela ainda não é uma conversa aceita.</p>}
        {conversation.status === "aceita" && <>
          <p>As duas partes aceitaram. Esta conversa não cria compromisso nem libera telefone ou WhatsApp.</p>
          <form action={closeConversationAction}>
            <input type="hidden" name="conversationId" value={conversation.id} />
            <button className={styles.secondary} type="submit">Encerrar conversa</button>
          </form>
        </>}
        {conversation.status === "recusada" && <p>Esta solicitação terminou com a recusa registrada. Não é possível reabri-la nesta etapa.</p>}
        {conversation.status === "encerrada" && <p>Esta conversa foi encerrada e permanece disponível apenas para consulta do histórico.</p>}
      </section>

      {conversation.status === "aceita" && <PhoneConsentPanel
        viewerId={session.user.id}
        context={{ kind: "conversation", id: conversation.id }}
        phoneStatus={query.phoneStatus}
        phoneContext={query.phoneContext}
      />}

      <section className={styles.messages} aria-labelledby="messages-title">
        <header className={styles.messagesHeader}>
          <div><h2 id="messages-title">Mensagens</h2><p>Texto simples, privado às duas partes desta candidatura.</p></div>
          <span className={styles.messageCount}>{messages.messages.length}{messages.hasOlder ? "+" : ""} nesta página</span>
        </header>
        {messages.invalidCursor && <p className={styles.error} role="alert">O marcador do histórico não é válido. Volte à conversa para carregar as mensagens mais recentes.</p>}
        {messages.messages.length ? <ol className={styles.messageList} aria-label="Histórico de mensagens">
          {messages.messages.map((message) => <li key={message.id} className={message.side === "you" ? styles.ownMessage : styles.otherMessage}>
            <div className={styles.bubble}><strong>{message.side === "you" ? "Você" : counterpart}</strong><p>{message.body}</p><time dateTime={message.createdAt.toISOString()}>{formatTimestamp(message.createdAt)}</time></div>
          </li>)}
        </ol> : <p className={styles.emptyMessages}>Ainda não há mensagens. Quando a conversa estiver aceita, vocês podem combinar os próximos passos por aqui.</p>}
        {messages.olderCursor && <Link className={styles.loadOlder} href={`/conversas/${id}?before=${encodeURIComponent(messages.olderCursor)}#messages-title`}>Carregar mensagens anteriores</Link>}
        {conversation.status === "aceita" && !conversation.isBlocked && <MessageComposer conversationId={conversation.id} />}
        {conversation.isBlocked && <p className={styles.blockedNotice} role="status">O envio está bloqueado para esta dupla. As mensagens anteriores continuam visíveis.</p>}
        {conversation.status !== "aceita" && <p className={styles.readOnlyNotice}>O envio fica disponível somente enquanto a conversa estiver aceita e aberta.</p>}
      </section>

      {conversation.status === "aceita" && !conversation.isBlocked && <section className={styles.blockSection} aria-label="Controles de segurança">
        <div><p>Bloqueará novas mensagens entre vocês em qualquer conversa. O bloqueio não encerra um compromisso nem apaga o histórico, e não há opção de desfazer nesta versão.</p>
        <label><input type="checkbox" name="confirmBlock" form="block-conversation-form" required /> Confirmo que quero bloquear novas mensagens</label></div>
        <form id="block-conversation-form" action={blockConversationParticipantAction}>
          <input type="hidden" name="conversationId" value={conversation.id} />
          <button className={styles.secondary} type="submit">Bloquear novas mensagens</button>
        </form>
      </section>}

      <section className={styles.history} aria-labelledby="conversation-history-title">
        <h2 id="conversation-history-title">Histórico de estados</h2>
        <ol>
          {conversation.events.map((event) => <li key={`${event.type}-${event.createdAt.toISOString()}`}>
            <strong>{eventLabels[event.type]}</strong>
            <span>{event.actorSide === "contratante" ? "Contratante" : "Trabalhador"} · {formatTimestamp(event.createdAt)}</span>
          </li>)}
        </ol>
      </section>
      <Link className={styles.secondary} href={`/denunciar?tipo=conversa&id=${id}`}>Denunciar conversa</Link>
    </article>
  </section>;
}
