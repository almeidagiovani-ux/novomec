import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const page = read("../src/app/page.tsx");
const layout = read("../src/app/layout.tsx");
const accessLink = read("../src/app/_components/header-access-link.tsx");
const styles = read("../src/app/landing.module.css");
const globalStyles = read("../src/app/globals.css");
const gallery = read("../src/app/_components/hero-gallery.tsx");
const localDemo = read("../src/app/dev/demo/page.tsx");

test("a landing keeps its main content server-rendered and explains the current product", () => {
  assert.doesNotMatch(page, /^\s*"use client"/);
  assert.match(page, /<h1 id="landing-title">Diárias e vagas locais, com o combinado à vista\.<\/h1>/);
  assert.match(page, /perfil profissional ou publique uma vaga/);
  assert.match(page, /horário e valor antes de seguir/);
  assert.match(page, /Prévia local: cadastre perfis, publique vagas e consulte oportunidades\./);
  assert.match(page, /Cada conta usa um único modo: trabalhar ou contratar\./);
});

test("landing oferece um CTA principal Entre agora e repete a mesma ação no final", () => {
  assert.equal((page.match(/href="\/entrar"/g) ?? []).length, 2);
  assert.equal((page.match(/Entre agora/g) ?? []).length, 2);
  assert.match(page, /className=\{styles\.primaryCta\} href="\/entrar"|className=\{styles\.primaryCta\} href="\/entrar"/);
  assert.match(page, /className=\{styles\.closingCta\} href="\/entrar"/);
  assert.match(accessLink, /authenticated \? "\/conta" : onLoginPage \? "\/" : "\/entrar"/);
});

test("a explicação principal tem exatamente três passos, sem formulário na landing", () => {
  const stepSource = page.match(/const steps = \[([\s\S]*?)\n\];/)?.[1] ?? "";
  assert.equal((stepSource.match(/number: "0[1-3]"/g) ?? []).length, 3);
  assert.match(page, /Escolha como participar/);
  assert.match(page, /Monte seu perfil ou publique uma vaga/);
  assert.match(page, /Consulte e demonstre interesse/);
  assert.match(page, /<ol className=\{styles\.stepsGrid\}>/);
  assert.doesNotMatch(page, /<form|<input|fetch\(/);
});

test("o princípio de confiança é apresentado sem prometer recursos inexistentes", () => {
  assert.match(page, /Compareceu <span>·<\/span> Pagou <span>·<\/span> Era como combinado/);
  assert.match(page, /Esse é o princípio de confiança/);
  assert.match(page, /conversas dependem do aceite; compromissos, da confirmação dos dois lados/);
  assert.match(page, /Pagamentos, avaliações e histórico de comparecimento não estão disponíveis/);
  assert.doesNotMatch(page, /nota média|milhares de|milhares de usuários|garantimos pagamento|risco zero|ainda não intermedeia conversa nem seleção/i);
});

test("a sequência da landing segue a estrutura do SSD e não reintroduz demonstrações ou catálogo fictício", () => {
  const ids = [...page.matchAll(/<section id="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(ids, ["inicio", "explore", "method", "limeira"]);
  assert.doesNotMatch(page, /DemoSwitcher|Demonstração|funções de amostra|Categorias/i);
});

test("o cabeçalho mantém uma faixa sticky full width com marca e CTA, sem menu de seção", () => {
  assert.match(layout, /<header className="siteHeader">/);
  assert.match(layout, /className="brand"/);
  assert.match(layout, /<HeaderAccessLink authenticated=\{Boolean\(session\?\.user\)\} \/>/);
  assert.doesNotMatch(layout, /SectionNav|section-nav/);
  assert.match(globalStyles, /\.siteHeader\s*\{[^}]*position:\s*sticky[^}]*top:\s*0[^}]*width:\s*100%/s);
  assert.match(globalStyles, /\.siteHeader:has\(\+ main > \.landing\)[^{]*\{[^}]*background:\s*rgba\(18,\s*59,\s*42,\s*\.88\)/s);
  assert.match(globalStyles, /\.siteHeader:has\(\+ main > \.landing\) \.loginLink\s*\{[^}]*background:\s*#d99a2b/s);
  assert.match(globalStyles, /@media\s*\(max-width:\s*1120px\)[\s\S]*?\.siteHeader:has\(\+ main > \.landing\)\s*\{[^}]*margin-bottom:\s*0[^}]*background:\s*#faf7f0/s);
});

test("a marca, tipografia e paleta seguem a identidade do SSD", () => {
  assert.match(layout, /Inter\(/);
  assert.match(layout, /Sora\(/);
  assert.match(layout, /title: "Freela Limeira \| Diárias e vagas em Limeira e região"/);
  assert.match(layout, /className="brandMark"/);
  assert.match(layout, /className="brandLocal"/);
  assert.match(globalStyles, /--brand-bg:\s*#faf7f0/);
  assert.match(globalStyles, /--brand-green:\s*#123b2a/);
  assert.match(globalStyles, /--brand-action:\s*#176b4a/);
  assert.match(globalStyles, /--brand-amber:\s*#d99a2b/);
  assert.match(globalStyles, /--brand-graphite:\s*#20241f/);
});

test("hero fica panorâmica, reserva área da imagem e mantém texto legível", () => {
  assert.match(styles, /\.hero\s*\{[^}]*width:\s*100vw/s);
  assert.match(styles, /\.hero\s*\{[^}]*min-height:/s);
  assert.match(styles, /\.heroCopy h1\s*\{[^}]*color:\s*var\(--paper\)/s);
  assert.match(styles, /\.heroMedia::after/);
  assert.match(styles, /\.heroImage\[data-active="true"\]\s*\{[^}]*opacity:\s*1/s);
  assert.match(styles, /@media\s*\(max-width:\s*700px\)[\s\S]*?\.heroCopy\s*\{[^}]*padding:/s);
});

test("a galeria carrega a primeira foto no início e cenas adicionais só por interação", () => {
  assert.match(page, /<HeroGallery\s*\/>/);
  assert.match(gallery, /src=\{scenes\[0\]\.src\}[\s\S]*?preload/);
  assert.match(gallery, /\{loaded && scenes\.slice\(1\)\.map/);
  assert.match(gallery, /fetchPriority="low"/);
  assert.match(gallery, /onPointerEnter=\{startOnPointer\}/);
  assert.match(gallery, /onClick=\{showNextScene\}/);
  assert.match(gallery, /onFocus=\{\(\) => setLoaded\(true\)\}/);
  assert.match(gallery, /prefers-reduced-motion:\s*reduce/);
  assert.match(gallery, /if \(!hovering \|\| reducedMotion\) return/);
});

test("teclado, foco visível, responsividade e movimento reduzido têm estilos explícitos", () => {
  assert.match(globalStyles, /:focus-visible\s*\{[^}]*outline:/s);
  assert.match(styles, /\.primaryCta:focus-visible/);
  assert.match(styles, /\.imageNext:focus-visible/);
  assert.match(styles, /@media\s*\(max-width:\s*1120px\)/);
  assert.match(styles, /@media\s*\(max-width:\s*700px\)/);
  assert.match(styles, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(globalStyles, /prefers-reduced-motion:\s*reduce[\s\S]*?scroll-behavior:\s*auto/s);
});

test("a demonstração de sessão continua local e usa apenas contas fictícias", () => {
  assert.match(localDemo, /Acesso local fictício/);
  assert.match(localDemo, /Escolha uma conta de demonstração/);
  assert.match(localDemo, /demo-trabalhador/);
  assert.match(localDemo, /demo-contratante/);
  assert.match(localDemo, /demoAllowed/);
  assert.ok(existsSync(fileURLToPath(new URL("../src/app/vagas/page.tsx", import.meta.url))));
  assert.ok(existsSync(fileURLToPath(new URL("../src/app/vagas/nova/page.tsx", import.meta.url))));
  assert.ok(existsSync(fileURLToPath(new URL("../src/app/vagas/interesses/page.tsx", import.meta.url))));
});

test("as três fotos locais usadas no hero existem", () => {
  for (const image of ["hero", "explore", "regiao"]) {
    assert.ok(existsSync(fileURLToPath(new URL(`../public/freelancer-limeira-${image}.png`, import.meta.url))));
  }
});
