import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { CAROUSEL_INTERVAL_MS, carouselReducer, initialCarouselState, isPlaying, shouldAutoAdvance, type CarouselAction, type CarouselState } from "../src/domain/carousel.ts";
import { heroSlides } from "../src/app/_lib/hero-slides.ts";

const run = (state: CarouselState, ...actions: CarouselAction[]) => actions.reduce(carouselReducer, state);
const start = initialCarouselState(5);

test("avança a cada tick e volta ao primeiro depois do último", () => {
  assert.equal(CAROUSEL_INTERVAL_MS, 6000);
  assert.equal(run(start, { type: "tick" }).index, 1);
  assert.equal(run(start, ...Array.from({ length: 5 }, () => ({ type: "tick" }) as const)).index, 0);
  assert.equal(run(start, { type: "go", index: 3 }).index, 3);
  assert.equal(run(start, { type: "go", index: -1 }).index, 4);
});

test("pausar pelo botão para o avanço até retomar", () => {
  const paused = run(start, { type: "toggle" });
  assert.equal(isPlaying(paused), false);
  assert.equal(run(paused, { type: "tick" }).index, 0);
  const resumed = run(paused, { type: "toggle" });
  assert.equal(isPlaying(resumed), true);
  assert.equal(run(resumed, { type: "tick" }).index, 1);
});

test("hover e foco por teclado seguram o slide sem mudar o botão", () => {
  for (const hold of [{ type: "hover", value: true }, { type: "focus", value: true }] as const) {
    const held = run(start, hold);
    assert.equal(isPlaying(held), true, "botão continua em Pausar");
    assert.equal(shouldAutoAdvance(held), false);
    assert.equal(run(held, { type: "tick" }).index, 0);
    assert.equal(run(held, { ...hold, value: false }, { type: "tick" }).index, 1);
  }
});

test("escolher um exemplo pelas bolinhas pausa até a pessoa tocar em Retomar", () => {
  const chosen = run(start, { type: "go", index: 2 });
  assert.equal(chosen.index, 2);
  assert.equal(isPlaying(chosen), false, "botão passa a Retomar");
  assert.equal(shouldAutoAdvance(chosen), false);
  assert.equal(run(chosen, { type: "hover", value: false }, { type: "focus", value: false }, { type: "tick" }).index, 2);
  const resumed = run(chosen, { type: "toggle" });
  assert.equal(isPlaying(resumed), true);
  assert.equal(run(resumed, { type: "tick" }).index, 3);
});

test("toque pausa de forma explícita", () => {
  const touched = run(start, { type: "touch" });
  assert.equal(isPlaying(touched), false);
  assert.equal(run(touched, { type: "hover", value: false }, { type: "tick" }).index, 0);
});

test("com menos movimento não roda sozinho, mas a navegação manual funciona", () => {
  const reduced = run(start, { type: "reducedMotion", value: true });
  assert.equal(isPlaying(reduced), false);
  assert.equal(run(reduced, { type: "tick" }).index, 0);
  assert.equal(run(reduced, { type: "go", index: 2 }).index, 2);
  const optedIn = run(reduced, { type: "toggle" });
  assert.equal(isPlaying(optedIn), true, "a pessoa pode pedir para rodar");
  assert.equal(run(optedIn, { type: "tick" }).index, 1);
});

test("um único exemplo não avança", () => {
  assert.equal(shouldAutoAdvance(initialCarouselState(1)), false);
});

test("seis exemplos ilustrativos com funções e fotos diferentes, todas existentes", () => {
  assert.equal(heroSlides.length, 6);
  assert.equal(new Set(heroSlides.map((slide) => slide.role)).size, 6);
  assert.equal(new Set(heroSlides.map((slide) => slide.image)).size, 6);
  for (const slide of heroSlides) {
    assert.match(slide.image, /^\/hero-[a-z]+\.jpg$/);
    assert.ok(existsSync(new URL(`../public${slide.image}`, import.meta.url)), slide.image);
    assert.match(slide.pay, /^R\$ \d+ pela diária$/);
    assert.match(slide.position.desktop, /^\d{1,3}% center$/);
    assert.match(slide.position.mobile, /^\d{1,3}% center$/);
  }
  assert.equal(heroSlides[0].image, "/hero-cozinha.jpg");
});

test("só a primeira foto é prioritária; região e controles acessíveis", () => {
  const source = readFileSync(new URL("../src/app/_components/hero-carousel.tsx", import.meta.url), "utf8");
  assert.match(source, /index === 0 \? \{ preload: true, fetchPriority: "high" as const \} : \{ loading: "lazy" as const \}/);
  assert.match(source, /aria-roledescription="carrossel"/);
  assert.match(source, /aria-live=\{autoAdvance \? "off" : "polite"\}/);
  assert.match(source, /aria-label=\{`Exemplo \$\{index \+ 1\} de \$\{total\}`\}/);
  assert.match(source, /\{playing \? "Pausar" : "Retomar"\}/);
  const css = readFileSync(new URL("../src/app/home.module.css", import.meta.url), "utf8");
  assert.match(css, /\.carouselLayer \{ opacity: 0; transition: opacity 500ms ease; \}/);
  assert.match(css, /prefers-reduced-motion[\s\S]*\.carouselLayer/);
});
