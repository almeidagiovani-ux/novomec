import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { accountModeOf } from "@/domain/login-modes";
import { readPixConfig } from "@/domain/pix";
import { readProfileForUser } from "@/server/profile";
import { canModerate } from "@/server/moderation";
import { Icon } from "@/app/_components/icons";
import { Avatar, Chip, ListRow, SectionTitle } from "@/app/_components/ui/ui";
import ui from "@/app/_components/ui/ui.module.css";
import { ProfileForm } from "./profile-form";
import styles from "./profile.module.css";

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ foto?: string; modo?: string }> }) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/entrar");
  const [data, admin] = await Promise.all([readProfileForUser(userId), canModerate(userId)]);
  if (!data) redirect("/entrar");
  const { foto, modo } = await searchParams;
  const profile = data.profile;
  const mode = accountModeOf(data);
  const preferredMode = modo === "trabalhar" ? "worker" : modo === "contratar" ? "hirer" : null;
  const complete = data.missing.length === 0;
  const place = [profile?.neighborhood, profile?.city].filter(Boolean).join(", ");

  return <div className={styles.page}>
    <header className={styles.header}>
      {profile?.photoKey
        ? <Image className={styles.photo} src="/api/conta/foto" alt={`Foto de ${profile.displayName ?? "perfil"}`} width={64} height={64} unoptimized />
        : <Avatar name={profile?.displayName ?? data.accountName} size="lg" />}
      <div className={styles.headerText}>
        <h1>{profile?.displayName ?? "Seu perfil"}</h1>
        <p>
          {complete ? <Chip icon="check" tone="success">Perfil completo</Chip> : <Chip icon="clock" tone="accent">{data.missing.length} {data.missing.length === 1 ? "item pendente" : "itens pendentes"}</Chip>}
          {mode && <Chip icon={mode === "worker" ? "worker" : "store"} tone="primary">{mode === "worker" ? "Trabalhar" : "Contratar"}</Chip>}
          {place && <span className={styles.place}><Icon name="pin" size={15} />{place}</span>}
        </p>
      </div>
    </header>

    {data.demo && <p className={styles.notice}><Icon name="shield" size={16} />Demonstração local com contas fictícias.</p>}
    {foto && <p className={styles.saved} role="status"><Icon name="check" size={16} />Foto atualizada.</p>}
    {preferredMode && preferredMode !== mode && <p className={styles.notice} role="status"><Icon name="sliders" size={16} />Confira os dados de {preferredMode === "worker" ? "Trabalhar" : "Contratar"} e salve para trocar de modo.</p>}
    {!complete && <div className={styles.missing}>
      <p><strong>Para continuar, falta:</strong></p>
      <ul>{data.missing.map((item) => <li key={item}><Icon name="arrow" size={14} />{item}</li>)}</ul>
    </div>}

    <ProfileForm data={data} preferredMode={preferredMode} />

    {profile && <section className={styles.card} aria-labelledby="photo-title">
      <SectionTitle id="photo-title" icon="camera">Foto de perfil</SectionTitle>
      <form action="/api/conta/foto" method="post" encType="multipart/form-data" className={styles.photoForm}>
        <p className={styles.help}>JPG, PNG ou WebP de até 2 MB. A foto é redimensionada e os metadados são removidos.</p>
        <label className={styles.field}>Escolher foto<input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required /></label>
        <button className={styles.secondaryButton} type="submit"><Icon name="camera" size={18} />Enviar foto</button>
      </form>
    </section>}

    <section className={styles.card} aria-labelledby="privacy-title">
      <SectionTitle id="privacy-title" icon="shield">Privacidade e avisos</SectionTitle>
      <ListRow icon="bell" title="Avisos neste aparelho" subtitle="Ligue ou desligue as notificações do navegador" href="/avisos" />
      <ListRow icon="phone" title="Telefone nas conversas" subtitle="Você decide em cada conversa se mostra o seu número" href="/conversas" />
      <ListRow icon="lock" title="Endereço" subtitle="Só cidade e bairro aparecem no seu perfil" />
      <Link className={styles.secondaryButton} href="/api/conta/dados" prefetch={false} download><Icon name="list" size={18} />Baixar meus dados</Link>
      {!data.demo && <ListRow icon="lock" title="Excluir minha conta" subtitle="Apagar os dados do seu perfil e encerrar o acesso" href="/conta/excluir" tone="danger" />}
    </section>

    <section className={styles.card} aria-labelledby="account-title">
      <SectionTitle id="account-title" icon="user">Conta</SectionTitle>
      {readPixConfig(process.env) && <ListRow icon="heart" title="Apoiar via Pix" subtitle="Contribuição voluntária para a Freela Limeira" href="/apoie?voltar=perfil" />}
      {admin && <ListRow icon="shield" title="Moderação" subtitle="Analisar contestações" href="/admin" />}
      <form action={async () => {
        "use server";
        await signOut({ redirectTo: "/entrar" });
      }}>
        <button type="submit" className={`${ui.row} ${styles.rowButton}`}>
          <span className={ui.rowIcon} aria-hidden="true"><Icon name="logout" size={20} /></span>
          <span className={ui.rowText}><span className={ui.rowTitle}>Sair</span><span className={ui.rowSubtitle}>Encerrar a sessão neste aparelho</span></span>
        </button>
      </form>
    </section>
  </div>;
}
