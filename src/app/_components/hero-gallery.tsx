"use client";

import Image from "next/image";
import { useEffect, useState, type PointerEvent } from "react";
import { Icon } from "./icons";
import styles from "../landing.module.css";

const scenes = [
  { src: "/freelancer-limeira-hero.png" },
  { src: "/freelancer-limeira-regiao.png" },
  { src: "/freelancer-limeira-explore.png" },
];

export function HeroGallery() {
  const [loaded, setLoaded] = useState(false);
  const [activeScene, setActiveScene] = useState(0);
  const [hovering, setHovering] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setReducedMotion(preference.matches);
    updatePreference();
    preference.addEventListener("change", updatePreference);
    return () => preference.removeEventListener("change", updatePreference);
  }, []);

  useEffect(() => {
    if (!hovering || reducedMotion) return;
    const interval = window.setInterval(() => {
      setActiveScene((current) => (current + 1) % scenes.length);
    }, 5200);
    return () => window.clearInterval(interval);
  }, [hovering, reducedMotion]);

  function startOnPointer(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "touch" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setLoaded(true);
    setHovering(true);
  }

  function showNextScene() {
    setLoaded(true);
    setActiveScene((current) => (current + 1) % scenes.length);
  }

  return (
    <figure className={styles.heroFigure}>
      <div
        className={styles.heroMedia}
        data-scene={activeScene + 1}
        onPointerEnter={startOnPointer}
        onPointerLeave={() => setHovering(false)}
      >
        <Image
          className={styles.heroImage}
          src={scenes[0].src}
          alt=""
          fill
          sizes="100vw"
          fetchPriority="high"
          preload
          data-active={activeScene === 0}
        />
        {loaded && scenes.slice(1).map((scene, index) => {
          const sceneIndex = index + 1;
          return <Image
            key={scene.src}
            className={styles.heroImage}
            src={scene.src}
            alt=""
            fill
            sizes="100vw"
            loading="eager"
            fetchPriority="low"
            data-active={activeScene === sceneIndex}
          />;
        })}
      </div>
      <figcaption className={styles.imageCaption}>
        <span className={styles.imageLocation}><Icon name="pin" size={15} /> Limeira e região</span>
        <button
          className={styles.imageNext}
          type="button"
          onFocus={() => setLoaded(true)}
          onClick={showNextScene}
          aria-label={`Ver próxima imagem. Imagem ${activeScene + 1} de ${scenes.length}`}
        >
          <span>Imagem {activeScene + 1} de {scenes.length}</span>
          <span>Ver outra cena</span>
          <Icon name="arrow" size={16} />
        </button>
      </figcaption>
    </figure>
  );
}
