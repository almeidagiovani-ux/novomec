import { privatePageMetadata } from "@/app/_lib/seo-metadata";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { MarkAllNotifications, NotificationActions } from "@/app/avisos/notification-actions";
import { PushPreference } from "@/app/avisos/push-preference";
import { countUnreadNotifications, listInternalNotifications } from "@/server/internal-notifications";
import { getWebPushPublicSettings } from "@/server/web-push-config";
import styles from "./notifications.module.css";

export const metadata = privatePageMetadata;

const formatDate = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "medium",
  timeStyle: "short",
});

export default async function NoticesPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/entrar");
  const [notices, unreadCount] = await Promise.all([
    listInternalNotifications(session.user.id),
    countUnreadNotifications(session.user.id),
  ]);
  const pushSettings = getWebPushPublicSettings();

  return <section className={styles.page}>
    <nav className={styles.pageNav} aria-label="Navegação da conta">
      <Link className={styles.back} href="/conta">Minha conta</Link>
      <Link href="/conversas">Conversas</Link>
      <Link href="/compromissos">Compromissos</Link>
    </nav>

    <header className={styles.header}>
      <p className={styles.eyebrow}>Atualizações da sua conta</p>
      <h1>Avisos</h1>
      <p>Receba aqui atualizações sobre candidaturas, conversas e compromissos. O conteúdo das mensagens e seus dados de contato não aparecem nos avisos.</p>
    </header>

    <PushPreference enabled={pushSettings.enabled} publicKey={pushSettings.publicKey} />

    <div className={styles.listHeading}>
      <h2 id="notification-list-heading" tabIndex={-1}>Caixa de avisos</h2>
      <p>{unreadCount === 1 ? "1 não lido" : `${unreadCount} não lidos`}</p>
      <MarkAllNotifications unreadCount={unreadCount} />
    </div>

    {notices.length ? <ol className={styles.noticeList}>
      {notices.map((notice) => <li key={notice.id}>
        <article className={`${styles.notice} ${notice.isRead ? styles.read : styles.unread}`}>
          <div className={styles.noticeTop}>
            <h3>{notice.title}</h3>
            <span className={styles.readState}>{notice.isRead ? "Lido" : "Não lido"}</span>
          </div>
          <p>{notice.message}</p>
          <time dateTime={notice.createdAt.toISOString()}>{formatDate.format(notice.createdAt)}</time>
          <NotificationActions
            notificationId={notice.id}
            href={notice.href}
            actionLabel={notice.action}
            isRead={notice.isRead}
          />
        </article>
      </li>)}
    </ol> : <div className={styles.empty}>
      <h2>Nenhum aviso por enquanto</h2>
      <p>Quando houver uma atualização sobre candidatura, conversa ou compromisso, ela aparecerá aqui.</p>
      <Link className={styles.primary} href="/conta">Voltar à minha conta</Link>
    </div>}
  </section>;
}
