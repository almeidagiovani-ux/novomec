import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { isVacancyIndexable, getPublicSiteOrigin } from "@/domain/seo-policy";
import { readProfileForUser } from "@/server/profile";
import { expressInterestAction, withdrawInterestAction } from "../actions";
import { getOpenVacancyById, interestStatusForUser } from "@/server/vacancies";
import styles from "../vacancies.module.css";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const [origin, vacancy] = await Promise.all([
    Promise.resolve(getPublicSiteOrigin(process.env.PUBLIC_SITE_URL, process.env.NODE_ENV)),
    getOpenVacancyById(id),
  ]);
  const canIndex = isVacancyIndexable(origin, vacancy?.demo ?? true);

  if (!canIndex || !vacancy) {
    return {
      title: "Detalhes da vaga | Freela Limeira",
      robots: { index: false, follow: false },
    };
  }

  const category = vacancy.functionName;
  const kind = vacancy.type === "diaria" ? "diária" : "fixa";
  return {
    title: `${category} em Limeira e região | Freela Limeira`,
    description: `Vaga ${kind} de ${category} em Limeira e região. Consulte horário, período e valor do trabalho.`,
    robots: { index: true, follow: true },
    alternates: { canonical: `/vagas/${id}` },
  };
}

function formatAmount(cents: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "full" })
    .format(new Date(`${value}T12:00:00-03:00`));
}

export default async function VacancyDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ interesse?: string; erro?: string }>;
}) {
  const [{ id }, query, session] = await Promise.all([params, searchParams, auth()]);
  const [vacancy, profile] = await Promise.all([
    getOpenVacancyById(id),
    session?.user?.id ? readProfileForUser(session.user.id) : Promise.resolve(null),
  ]);
  if (!vacancy) notFound();
  const isOwner = session?.user?.id === vacancy.ownerUserId;
  const interest = session?.user?.id && !isOwner ? await interestStatusForUser(session.user.id, id) : null;
  const workerReady = Boolean(profile?.worker && profile.profile?.displayName?.trim() && profile.profile.neighborhood?.trim() &&
    profile.functions.some((item) => item.active && item.slug === vacancy.functionSlug) && profile.availabilityWindows.length);
  const successMessage = query.interesse === "enviado"
    ? "Seu interesse foi registrado. A conversa depende do aceite da outra parte; seleção e compromisso exigem a confirmação dos dois lados."
    : query.interesse === "retirado" ? "Seu interesse foi retirado." : null;

  return <section className={`${styles.page} ${styles.detailsPage}`}>
    <Link className={styles.back} href="/vagas">← Voltar às vagas abertas</Link>
    {successMessage && <p className={styles.status} role="status">{successMessage}</p>}
    {query.erro === "interesse" && <p className={styles.formError} role="alert">Não foi possível registrar o interesse. Confira se seu perfil tem a função e a disponibilidade necessárias e tente novamente.</p>}
    {query.erro === "limite-interesse" && <p className={styles.formError} role="alert">Você atingiu o limite temporário de interesses. Aguarde um pouco e tente novamente.</p>}
    {query.erro === "interesse-indisponivel" && <p className={styles.formError} role="alert">Não foi possível registrar seu interesse agora. Tente novamente em instantes.</p>}
    {query.erro === "retirada" && <p className={styles.formError} role="alert">O interesse não pôde ser retirado. Atualize a página e tente novamente.</p>}
    {vacancy.demo && <p className={styles.demoNotice}>Demonstração local · vaga fictícia</p>}
    <article className={styles.detailCard}>
      <div className={styles.cardTop}><span className={styles.badge}>{vacancy.type === "diaria" ? "Diária" : "Vaga fixa"}</span><span>{vacancy.functionName}</span></div>
      <h1>{vacancy.title}</h1>
      <p className={styles.business}>{vacancy.establishmentName}</p>
      <div className={styles.detailFacts}>
        <div><span>Local</span><strong>{vacancy.neighborhood} · {vacancy.city}</strong>{vacancy.workplaceAddress && <small>{vacancy.workplaceAddress}</small>}</div>
        <div><span>Data do serviço ou primeiro turno</span><strong>{formatDate(vacancy.workDate)}</strong></div>
        <div><span>Horário</span><strong>{vacancy.startsAt.slice(0, 5)} às {vacancy.endsAt.slice(0, 5)}{vacancy.endsNextDay ? " (dia seguinte)" : ""}</strong></div>
        <div><span>Pagamento informado</span><strong>{formatAmount(vacancy.amountCents)}{vacancy.type === "diaria" ? " por diária" : " por período inicial acordado"}</strong></div>
      </div>
      <section className={styles.detailDescription} aria-labelledby="vacancy-description-title">
        <h2 id="vacancy-description-title">Sobre esta vaga</h2>
        <p>{vacancy.description}</p>
      </section>
      <div className={styles.detailNextStep}>
        {isOwner ? <>
          <p>Esta publicação é sua.{profile?.hirer ? " Acompanhe a vaga na área de publicações." : ""}</p>
          {profile?.hirer && <Link className={styles.primary} href="/vagas/minhas">Gerenciar publicação</Link>}
        </> : !session?.user?.id ? <>
          <p>Entre na sua conta e configure o modo Quero trabalhar para demonstrar interesse.</p>
          <Link className={styles.primary} href="/entrar">Entrar para continuar</Link>
        </> : !profile?.worker ? <>
          <p>A candidatura está disponível para contas no modo Quero trabalhar.</p>
          {!profile?.hirer && <Link className={styles.primary} href="/conta/perfil">Configurar meu perfil</Link>}
        </> : !workerReady ? <>
          <p>Para demonstrar interesse, complete seu bairro, esta função e sua disponibilidade.</p>
          <Link className={styles.primary} href="/conta/perfil">Completar perfil de trabalho</Link>
        </> : interest === "ativo" ? <>
          <p role="status">Você já demonstrou interesse nesta vaga.</p>
          <form action={withdrawInterestAction}><input type="hidden" name="vacancyId" value={vacancy.id} /><button className={styles.secondary} type="submit">Retirar interesse</button></form>
        </> : <>
          {interest === "retirado" && <p>Você retirou seu interesse anteriormente. Pode enviar novamente enquanto a vaga estiver aberta.</p>}
          <form action={expressInterestAction}><input type="hidden" name="vacancyId" value={vacancy.id} /><button className={styles.primary} type="submit">Demonstrar interesse</button></form>
        </>}
      </div>
    </article>
  </section>;
}
