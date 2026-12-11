import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { getPublicSiteOrigin } from "@/domain/seo-policy";
import { Icon } from "./_components/icons";
import styles from "./home.module.css";

const publicSiteOrigin = getPublicSiteOrigin(process.env.PUBLIC_SITE_URL, process.env.NODE_ENV);

export const metadata: Metadata = {
  alternates: publicSiteOrigin ? { canonical: "/" } : undefined,
};

// Recorte A (docs/RENOVACAO_REV2.md §5). Divergência do SSD registrada em docs/RENOVACAO_A.md:
// o SSD pede um único CTA "Entre agora"; o plano aprovado usa "Ver vagas" + "Quero contratar".
const steps = [
  {
    number: "1",
    title: "Encontre uma oportunidade",
    description: "Compare função, bairro, horário e valor antes de qualquer clique.",
  },
  {
    number: "2",
    title: "Demonstre interesse",
    description: "Seu interesse vai para quem publicou. Acompanhe o retorno no seu painel.",
  },
  {
    number: "3",
    title: "Confirme o combinado",
    description: "Quando a pessoa é selecionada e aceita os termos, o turno aparece em Compromissos para os dois lados.",
  },
];

const faq = [
  {
    question: "Demonstrar interesse confirma a diária?",
    answer: "Não. Quem publicou precisa selecionar você, e você precisa aceitar os termos. Só então o turno vira compromisso.",
  },
  {
    question: "A Freela Limeira recebe ou garante o pagamento?",
    answer: "Não. O valor fica escrito na vaga e o pagamento é combinado direto com quem contrata. A plataforma não processa pagamentos nesta versão.",
  },
  {
    question: "Meu telefone aparece na vaga ou no perfil?",
    answer: "Não. O telefone só é compartilhado se você autorizar, dentro de uma conversa aceita, e a autorização pode ser retirada.",
  },
  {
    question: "Posso trabalhar e contratar com a mesma conta?",
    answer: "Não. Cada conta usa um único modo: trabalhar ou contratar.",
  },
  {
    question: "Quem pode entrar agora?",
    answer: "A prévia está aberta para consulta. O acesso à conta está limitado aos participantes autorizados.",
  },
];

export default function Home() {
  return (
    <div className={`landing ${styles.home}`}>
      <section id="inicio" className={styles.hero} aria-labelledby="landing-title">
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}><Icon name="pin" size={16} /> Diárias e vagas · Limeira e região</p>
          <h1 id="landing-title">Encontre seu próximo turno em Limeira.</h1>
          <p className={styles.heroIntro}>
            Veja a função, o horário e o valor antes de demonstrar interesse. Se você contrata, publique uma diária com tudo que a pessoa precisa saber.
          </p>
          <div className={styles.heroActions}>
            <Link className={styles.primaryCta} href="/vagas">
              <span>Ver vagas</span><Icon name="arrow" size={18} />
            </Link>
            <Link className={styles.secondaryCta} href="/entrar">Quero contratar</Link>
          </div>
          <p className={styles.finePrint}>Cada conta usa um único modo: trabalhar ou contratar.</p>
        </div>

        <figure className={styles.heroFigure}>
          <div className={styles.heroMedia}>
            <Image
              className={styles.heroImage}
              src="/freelancer-limeira-hero.png"
              alt=""
              fill
              sizes="(max-width: 900px) 100vw, 46vw"
              preload
              fetchPriority="high"
            />
          </div>
          <figcaption className={styles.exampleCard} aria-label="Exemplo ilustrativo de vaga, não é uma vaga aberta">
            <span className={styles.exampleTag}>Exemplo ilustrativo</span>
            <strong className={styles.exampleRole}>Auxiliar de cozinha</strong>
            <dl className={styles.exampleTerms}>
              <div><dt><Icon name="pin" size={16} /><span>Local</span></dt><dd>Centro, Limeira</dd></div>
              <div><dt><Icon name="clock" size={16} /><span>Horário</span></dt><dd>17h–23h</dd></div>
              <div><dt><Icon name="money" size={16} /><span>Valor</span></dt><dd>R$ 120 pela diária</dd></div>
            </dl>
          </figcaption>
        </figure>
      </section>

      <section id="como-funciona" className={styles.section} aria-labelledby="steps-title">
        <header className={styles.sectionHeader}>
          <p className={styles.sectionEyebrow}>Como funciona</p>
          <h2 id="steps-title">Você vê o combinado antes de aceitar.</h2>
        </header>
        <ol className={styles.steps}>
          {steps.map((step) => (
            <li className={styles.step} key={step.number}>
              <span className={styles.stepNumber} aria-hidden="true">{step.number}</span>
              <h3>{step.title}</h3>
              <p>{step.description}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="para-quem-contrata" className={`${styles.section} ${styles.split}`} aria-labelledby="hirer-title">
        <div>
          <p className={styles.sectionEyebrow}>Para quem contrata</p>
          <h2 id="hirer-title">Precisa de alguém para um turno?</h2>
          <p className={styles.lead}>
            Publique função, horário, valor e o que a pessoa precisa saber. Veja quem demonstrou interesse e selecione uma pessoa.
          </p>
          <Link className={styles.textLink} href="/entrar">Entrar para publicar <Icon name="arrow" size={16} /></Link>
        </div>
        <ul className={styles.checklist}>
          <li><Icon name="publish" size={20} /><span><strong>Vaga completa.</strong> Função, data, horário e valor ficam juntos no anúncio.</span></li>
          <li><Icon name="worker" size={20} /><span><strong>Interessados em um lugar.</strong> Cada vaga mostra quem demonstrou interesse.</span></li>
          <li><Icon name="calendar" size={20} /><span><strong>Seleção não é confirmação.</strong> O compromisso só existe depois do aceite da pessoa selecionada.</span></li>
        </ul>
      </section>

      <section id="confianca" className={styles.trust} aria-labelledby="trust-title">
        <div className={styles.trustInner}>
          <p className={styles.sectionEyebrow}>Confiança e limites</p>
          <h2 id="trust-title">Um combinado claro evita surpresa.</h2>
          <p>
            Função, horário e valor ficam juntos. Seleção não é confirmação: o compromisso depende do aceite. Nesta prévia ainda não há pagamentos, avaliações nem histórico de comparecimento.
          </p>
        </div>
      </section>

      <section id="duvidas" className={styles.section} aria-labelledby="faq-title">
        <header className={styles.sectionHeader}>
          <p className={styles.sectionEyebrow}>Dúvidas</p>
          <h2 id="faq-title">Perguntas frequentes</h2>
        </header>
        <div className={styles.faq}>
          {faq.map((item) => (
            <details className={styles.faqItem} key={item.question}>
              <summary>{item.question}</summary>
              <p>{item.answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section id="comecar" className={styles.closing} aria-labelledby="closing-title">
        <h2 id="closing-title">Qual é seu próximo passo?</h2>
        <div className={styles.heroActions}>
          <Link className={styles.primaryCta} href="/vagas"><span>Ver vagas</span><Icon name="arrow" size={18} /></Link>
          <Link className={styles.secondaryCta} href="/entrar">Quero contratar</Link>
        </div>
      </section>

      <footer className={styles.footer}>
        <p><strong>Freela Limeira</strong> · Limeira e região</p>
        <nav aria-label="Rodapé">
          <a href="#como-funciona">Como funciona</a>
          <Link href="/vagas">Vagas</Link>
          <Link href="/entrar">Entrar</Link>
        </nav>
      </footer>
    </div>
  );
}
