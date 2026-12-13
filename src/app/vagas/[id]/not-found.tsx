import Link from "next/link";
import styles from "../vacancies.module.css";

// Vaga que fechou entre a busca e o clique, ou endereço que não existe.
export default function VacancyNotFound() {
  return <section className={`${styles.page} ${styles.detailsPage}`}>
    <div className={styles.empty}>
      <h1>Esta vaga foi encerrada</h1>
      <p>Ela não recebe mais interesse ou não está disponível. As vagas abertas continuam na lista.</p>
      <Link className={styles.primary} href="/vagas">Voltar às vagas</Link>
    </div>
  </section>;
}
