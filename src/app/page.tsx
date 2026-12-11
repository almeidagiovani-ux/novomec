import Link from "next/link";
import type { Metadata } from "next";
import { getPublicSiteOrigin } from "@/domain/seo-policy";
import { HeroGallery } from "./_components/hero-gallery";
import { Icon } from "./_components/icons";
import styles from "./landing.module.css";

const publicSiteOrigin = getPublicSiteOrigin(process.env.PUBLIC_SITE_URL, process.env.NODE_ENV);

export const metadata: Metadata = {
  alternates: publicSiteOrigin ? { canonical: "/" } : undefined,
};

const steps = [
  {
    number: "01",
    title: "Escolha como participar",
    description: "Escolha se a sua conta é para trabalhar ou contratar.",
  },
  {
    number: "02",
    title: "Monte seu perfil ou publique uma vaga",
    description: "Informe função e disponibilidade; ou descreva o turno, horário, valor e estabelecimento.",
  },
  {
    number: "03",
    title: "Consulte e demonstre interesse",
    description: "Veja vagas abertas e registre seu interesse. A conversa depende do aceite da outra parte; o compromisso só se confirma após seleção e aceite dos dois lados.",
  },
];

export default function Home() {
  return (
    <div className={styles.landing}>
      <section id="inicio" className={styles.hero} aria-labelledby="landing-title">
        <HeroGallery />
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}><Icon name="pin" size={16} /> Limeira e região</p>
          <h1 id="landing-title">Diárias e vagas locais, com o combinado à vista.</h1>
          <p className={styles.heroIntro}>
            Crie seu perfil profissional ou publique uma vaga para bares, restaurantes e eventos. Consulte função, horário e valor antes de seguir.
          </p>
          <p className={styles.availabilityNote}>
            Prévia local: cadastre perfis, publique vagas e consulte oportunidades.
          </p>
          <div className={styles.heroActions}>
            <Link className={styles.primaryCta} href="/entrar">
              <span>Entre agora</span><Icon name="arrow" size={18} />
            </Link>
          </div>
          <p className={styles.heroFinePrint}>Cada conta usa um único modo: trabalhar ou contratar.</p>
        </div>
      </section>

      <section id="explore" className={styles.stepsSection} aria-labelledby="steps-title">
        <header className={styles.sectionHeader}>
          <p className={styles.sectionEyebrow}>Simples para começar</p>
          <h2 id="steps-title">Como funciona</h2>
          <p>Da escolha do seu modo até a vaga com os detalhes do trabalho.</p>
        </header>
        <ol className={styles.stepsGrid}>
          {steps.map((step) => (
            <li className={styles.stepCard} key={step.number}>
              <span className={styles.stepNumber}>{step.number}</span>
              <h3>{step.title}</h3>
              <p>{step.description}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="method" className={styles.methodSection} aria-labelledby="method-title">
        <div className={styles.methodInner}>
          <p className={styles.sectionEyebrow}>O que importa no trabalho</p>
          <h2 id="method-title">Compareceu <span>·</span> Pagou <span>·</span> Era como combinado</h2>
          <p className={styles.methodCopy}>
            Esse é o princípio de confiança da Freela Limeira. Nesta prévia, conversas dependem do aceite; compromissos, da confirmação dos dois lados. Pagamentos, avaliações e histórico de comparecimento não estão disponíveis.
          </p>
        </div>
      </section>

      <section id="limeira" className={styles.closing} aria-labelledby="closing-title">
        <div className={styles.closingCopy}>
          <p className={styles.sectionEyebrow}>Limeira e região</p>
          <h2 id="closing-title">Conheça os fluxos da prévia local.</h2>
          <p>Na prévia local, cadastre um perfil, publique uma vaga e consulte oportunidades. Pagamentos e avaliações não estão disponíveis.</p>
        </div>
        <Link className={styles.closingCta} href="/entrar"><span>Entre agora</span><Icon name="arrow" size={19} /></Link>
      </section>
    </div>
  );
}
