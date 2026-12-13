import Link from "next/link";
import { PolicyPage } from "@/app/_components/policy-page";
import { privatePageMetadata } from "@/app/_lib/seo-metadata";
import { legalDocumentsPublished, privacyContact, TERMS_VERSION } from "@/domain/legal";

export const metadata = { ...privatePageMetadata, title: "Privacidade | Freela Limeira" };

export default function PrivacyPage() {
  const contact = privacyContact(process.env.PRIVACY_CONTACT_EMAIL);
  const published = legalDocumentsPublished(process.env);
  return <PolicyPage title="Política de privacidade" version={published ? TERMS_VERSION : undefined}>
    {contact && <section>
      <h2>Quem cuida dos seus dados</h2>
      <p>A Freela Limeira opera esta plataforma. O canal do responsável pelo tratamento de dados é <a href={`mailto:${contact}`}>{contact}</a>.</p>
    </section>}
    <section>
      <h2>Dados usados na plataforma</h2>
      <p>Usamos nome, e-mail e identificador da conta Google para autenticar e proteger seu acesso. Os dados que você fornece permitem montar seu perfil, buscar oportunidades, organizar candidaturas e combinar turnos. Quem contrata pode cadastrar o estabelecimento e divulgar um local comercial. Guardamos as interações necessárias para manter o histórico e analisar denúncias e contestações.</p>
    </section>
    <section>
      <h2>Quem pode ver</h2>
      <p>As vagas podem ser consultadas publicamente. Perfis profissionais mostram dados de trabalho e localização aproximada. Conversas e compromissos ficam entre as partes. Relatos só são revelados conforme as regras do turno. A moderação tem acesso ao que precisa para analisar casos. Seu telefone pode ser exibido à outra parte se você autorizar em um contexto elegível. Você pode revogar esse compartilhamento.</p>
    </section>
    <section>
      <h2>Serviços usados</h2>
      <p>O Google autentica a conta. A hospedagem usa AWS e o acesso ao site passa pela Cloudflare. Os pagamentos pelas diárias são combinados entre as partes.</p>
    </section>
    <section>
      <h2>Por quanto tempo</h2>
      <p>Os dados do perfil e de acesso são usados enquanto a conta estiver ativa. A exclusão remove o acesso, o perfil e o conteúdo pessoal da conta. O histórico necessário à outra parte é mantido sem exibir seu nome nem os textos enviados. Cópias de segurança e registros de moderação podem permanecer pelo período necessário para recuperação, segurança e atendimento de obrigações legais.</p>
    </section>
    <section>
      <h2>Acessar e corrigir seus dados</h2>
      <p>No <Link href="/conta/perfil">seu perfil</Link>, você pode corrigir os dados de cadastro, baixar uma cópia em JSON e excluir sua conta. Você também pode pedir confirmação de tratamento, correção, acesso, portabilidade, eliminação, revogação do consentimento e informações sobre compartilhamento, conforme o caso.</p>
      {contact ? <p>Para outras solicitações sobre seus dados, escreva para <a href={`mailto:${contact}`}>{contact}</a>.</p>
        : <p>O canal de contato para pedidos sobre dados pessoais será informado na versão publicada desta política.</p>}
    </section>
  </PolicyPage>;
}
