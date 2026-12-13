import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const page = read("../src/app/page.tsx");
const layout = read("../src/app/layout.tsx");
const accessLink = read("../src/app/_components/header-access-link.tsx");
const styles = read("../src/app/home.module.css");
const globalStyles = read("../src/app/globals.css");
const localDemo = read("../src/app/dev/demo/page.tsx");

test("a landing é renderizada no servidor e explica o produto atual (Recorte A)", () => {
  assert.doesNotMatch(page, /^\s*"use client"/);
  assert.equal((page.match(/<h1[ >]/g) ?? []).length, 1);
  assert.match(page, /<h1 id="landing-title">Encontre seu próximo turno em Limeira\.<\/h1>/);
  assert.match(page, /Veja a função, o horário e o valor antes de demonstrar interesse/);
  assert.match(page, /Cada conta usa um único modo: trabalhar ou contratar\./);
  assert.doesNotMatch(page, /<form|<input|fetch\(/);
});

test("CTAs levam a rotas reais e se repetem no final (divergência do SSD registrada)", () => {
  assert.equal((page.match(/className=\{styles\.primaryCta\} href="\/vagas"/g) ?? []).length, 2);
  assert.equal((page.match(/className=\{styles\.secondaryCta\} href="\/entrar"/g) ?? []).length, 2);
  assert.match(page, /docs\/RENOVACAO_A\.md/);
  assert.match(accessLink, /authenticated \? "\/conta" : onLoginPage \? "\/" : "\/entrar"/);
  assert.match(accessLink, /Entre agora/);
});

test("a ordem das seções segue o plano aprovado", () => {
  const ids = [...page.matchAll(/<section id="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(ids, ["inicio", "como-funciona", "para-quem-contrata", "confianca", "duvidas", "comecar"]);
  const stepSource = page.match(/const steps = \[([\s\S]*?)\n\];/)?.[1] ?? "";
  assert.equal((stepSource.match(/number: "[1-3]"/g) ?? []).length, 3);
  assert.doesNotMatch(page, /DemoSwitcher|HeroGallery/);
});

test("o exemplo é marcado como ilustrativo e não promete recursos inexistentes", () => {
  const carousel = read("../src/app/_components/hero-carousel.tsx");
  assert.match(page, /<HeroCarousel slides=\{heroSlides\} \/>/);
  assert.match(carousel, /Exemplo ilustrativo/);
  assert.match(carousel, /não é uma vaga aberta/);
  assert.doesNotMatch(carousel, /href=/, "exemplo ilustrativo nunca vira link de vaga");
  assert.match(page, /Depois do turno, cada parte pode registrar como foi o trabalho/);
  assert.match(page, /A plataforma não processa pagamentos nesta versão/);
  assert.doesNotMatch(page, /nota média|milhares de|garantimos pagamento|risco zero|empresa verificada/i);
});

test("rodapé só aponta para destinos reais", () => {
  const footer = page.slice(page.indexOf("<footer"));
  const targets = [...footer.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(targets, ["#como-funciona", "/vagas", "/apoie", "/privacidade", "/termos", "/entrar"]);
  assert.match(read("../src/app/apoie/page.tsx"), /export default async function SupportPage/);
});

test("o cabeçalho mantém faixa sticky com marca e acesso", () => {
  assert.match(layout, /<header className="siteHeader">/);
  assert.match(layout, /className="brand"/);
  assert.match(layout, /<HeaderAccessLink authenticated=\{Boolean\(session\?\.user\)\}[^>]*\/>/);
  assert.match(globalStyles, /\.siteHeader\s*\{[^}]*position:\s*sticky[^}]*top:\s*0[^}]*width:\s*100%/s);
});

test("tokens em camadas seguem a paleta Índigo + coral", () => {
  // Paleta Índigo + coral e Plus Jakarta Sans, escolhidas em 13/12/2026 (docs/APP_SHELL.md).
  assert.match(layout, /Plus_Jakarta_Sans\(/);
  assert.match(layout, /title: "Freela Limeira \| Diárias e vagas em Limeira e região"/);
  assert.match(globalStyles, /--mist-50:\s*#f3f4fa/);
  assert.match(globalStyles, /--color-action-primary:\s*var\(--indigo-700\)/);
  assert.match(globalStyles, /--indigo-700:\s*#4338ca/);
  assert.match(globalStyles, /--color-accent-warm:\s*var\(--coral-700\)/);
  assert.match(globalStyles, /--radius-card:\s*16px/);
  assert.doesNotMatch(styles, /#[0-9a-f]{3,6}\b/i);
});

test("teclado, foco visível, toque e movimento reduzido têm estilos explícitos", () => {
  assert.match(globalStyles, /:focus-visible\s*\{[^}]*outline:/s);
  assert.match(styles, /\.primaryCta:focus-visible/);
  assert.match(styles, /\.faqItem summary:focus-visible/);
  assert.match(styles, /\.primaryCta,\r?\n\.secondaryCta \{[^}]*min-height:\s*3rem/s);
  assert.match(styles, /@media\s*\(max-width:\s*900px\)/);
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
