import { privatePageMetadata } from "@/app/_lib/seo-metadata";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { readProfileForUser } from "@/server/profile";
import { getActiveVacancyFunctions } from "@/server/vacancies";
import { VacancyForm } from "../vacancy-form";
import styles from "../vacancies.module.css";

export const metadata = privatePageMetadata;

export default async function NewVacancyPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/entrar");
  const profile = await readProfileForUser(session.user.id);
  if (!profile?.hirer) redirect("/conta/perfil");
  const [functions] = await Promise.all([getActiveVacancyFunctions()]);
  const business = profile.establishment;
  const addressAvailable = Boolean(business?.street && business.streetNumber && business.neighborhood && business.city && business.state);

  return <section className={`${styles.page} ${styles.formLayout}`}>
    <div>
      <Link className={styles.back} href="/vagas">← Voltar para as vagas</Link>
      <header className={styles.intro}>
        <p className={styles.eyebrow}>Publicação do estabelecimento</p>
        <h1>Conte o que a equipe precisa</h1>
        <p>Informe função, horário, valor e prazo. A diária deixa de aparecer quando o turno começa; vagas fixas saem no prazo definido.</p>
      </header>
      <div className={styles.formCard}>
        <h2>{business?.name ?? "Seu estabelecimento"} · Limeira e região</h2>
        <VacancyForm functions={functions} addressAvailable={addressAvailable} />
      </div>
    </div>
    <aside className={styles.note}>
      <h2>Localização com sua autorização</h2>
      <p>Por padrão, mostramos só bairro e cidade. Ao autorizar, a rua e o número comerciais aparecem nos detalhes da vaga; o ponto no mapa só é incluído com as duas coordenadas válidas. O endereço residencial nunca é usado.</p>
    </aside>
  </section>;
}
