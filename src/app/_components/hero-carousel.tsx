"use client";

import Image from "next/image";
import { useEffect, useReducer, type CSSProperties } from "react";
import type { HeroSlide } from "@/app/_lib/hero-slides";
import { CAROUSEL_INTERVAL_MS, carouselReducer, initialCarouselState, isPlaying, shouldAutoAdvance } from "@/domain/carousel";
import { Icon } from "./icons";
import styles from "../home.module.css";

/*
 * Carrossel de exemplos ilustrativos da landing. Só o estado fica no cliente;
 * os dados vêm de src/app/_lib/hero-slides.ts pela página (Server Component).
 */
export function HeroCarousel({ slides }: { slides: readonly HeroSlide[] }) {
  const [state, dispatch] = useReducer(carouselReducer, slides.length, initialCarouselState);
  const playing = isPlaying(state);
  const autoAdvance = shouldAutoAdvance(state);
  const total = slides.length;

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => dispatch({ type: "reducedMotion", value: query.matches });
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!autoAdvance) return;
    const timer = window.setTimeout(() => dispatch({ type: "tick" }), CAROUSEL_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [autoAdvance, state.index]);

  return <div
    className={styles.carousel}
    role="region"
    aria-roledescription="carrossel"
    aria-label="Exemplos ilustrativos de vagas"
    onMouseEnter={() => dispatch({ type: "hover", value: true })}
    onMouseLeave={() => dispatch({ type: "hover", value: false })}
    onFocus={(event) => { if (event.target.matches(":focus-visible")) dispatch({ type: "focus", value: true }); }}
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) dispatch({ type: "focus", value: false }); }}
    onPointerDown={(event) => { if (event.pointerType === "touch" && !(event.target as HTMLElement).closest("button")) dispatch({ type: "touch" }); }}
  >
    <figure className={styles.heroFigure}>
      <div className={styles.heroMedia}>
        {slides.map((slide, index) => <Image
          key={index}
          className={`${styles.heroImage} ${styles.carouselLayer}`}
          data-active={index === state.index}
          style={{ "--hero-position": slide.position.desktop, "--hero-position-mobile": slide.position.mobile } as CSSProperties}
          src={slide.image}
          alt=""
          fill
          sizes="(max-width: 900px) 100vw, 46vw"
          {...(index === 0 ? { preload: true, fetchPriority: "high" as const } : { loading: "lazy" as const })}
        />)}
      </div>
      <figcaption className={styles.exampleCard} aria-label="Exemplo ilustrativo de vaga, não é uma vaga aberta">
        <span className={styles.exampleTag}>Exemplo ilustrativo</span>
        <div className={styles.carouselSlides} aria-live={autoAdvance ? "off" : "polite"}>
          {slides.map((slide, index) => <div
            key={index}
            className={styles.carouselSlide}
            data-active={index === state.index}
            role="group"
            aria-roledescription="slide"
            aria-label={`Exemplo ${index + 1} de ${total}`}
            aria-hidden={index !== state.index}
          >
            <strong className={styles.exampleRole}>{slide.role}</strong>
            <dl className={styles.exampleTerms}>
              <div><dt><Icon name="pin" size={16} /><span>Local</span></dt><dd>{slide.place}</dd></div>
              <div><dt><Icon name="clock" size={16} /><span>Horário</span></dt><dd>{slide.hours}</dd></div>
              <div><dt><Icon name="money" size={16} /><span>Valor</span></dt><dd>{slide.pay}</dd></div>
            </dl>
          </div>)}
        </div>
        {total > 1 && <div className={styles.carouselControls}>
          <button type="button" className={styles.carouselToggle} onClick={() => dispatch({ type: "toggle" })}>
            {playing ? "Pausar" : "Retomar"}<span className={styles.srOnly}> exemplos</span>
          </button>
          <div className={styles.carouselDots}>
            {slides.map((_, index) => <button
              key={index}
              type="button"
              className={styles.carouselDot}
              aria-label={`Exemplo ${index + 1} de ${total}`}
              aria-current={index === state.index ? "true" : undefined}
              onClick={() => dispatch({ type: "go", index })}
            />)}
          </div>
        </div>}
      </figcaption>
    </figure>
  </div>;
}
