import Link from "next/link";
import { PolicyPage } from "@/app/_components/policy-page";
import { privatePageMetadata } from "@/app/_lib/seo-metadata";
import { legalDocumentsPublished, TERMS_VERSION } from "@/domain/legal";

export const metadata = { ...privatePageMetadata, title: "Termos de uso | Freela Limeira" };

export default function TermsPage() {
  return <PolicyPage title="Termos de uso" version={legalDocumentsPublished(process.env) ? TERMS_VERSION : undefined}>
    <section>
      <h2>Conta e oportunidades</h2>
      <p>Use sua conta Google e escolha um modo de participação. Mantenha seus dados atualizados e publique informações corretas sobre função, local, horário e valor do trabalho.</p>
    </section>
    <section>
      <h2>Compromissos e pagamento</h2>
      <p>O compromisso é confirmado quando o contratante seleciona a candidatura e a pessoa selecionada aceita as condições. As partes combinam e realizam o pagamento diretamente. A Freela Limeira não recebe o pagamento do turno nem garante que seja feito.</p>
    </section>
    <section>
      <h2>Avaliações e contestações</h2>
      <p>Os relatos descrevem o que aconteceu em compromissos confirmados. Use informações verdadeiras. Quando a plataforma permitir contestar um relato, envie o motivo dentro do prazo informado na tela.</p>
    </section>
    <section>
      <h2>Respeito e privacidade</h2>
      <p>Respeite as outras pessoas e mantenha em sigilo os dados de contato que elas compartilham. Não publique ofertas fraudulentas, discriminatórias ou que violem direitos. Você pode denunciar conteúdo pela plataforma. A moderação analisa os casos e pode ocultar conteúdo, encerrar uma conversa ou suspender o acesso. Veja como seus dados são usados na <Link href="/privacidade">política de privacidade</Link>.</p>
    </section>
  </PolicyPage>;
}
