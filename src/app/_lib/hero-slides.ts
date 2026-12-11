/*
 * Exemplos ilustrativos do carrossel da landing. Não são vagas reais e nunca
 * viram link para uma vaga. Para trocar a foto de um exemplo, mude só `image`.
 * Enquanto as fotos 2–5 não chegam, todos usam /hero-cozinha.jpg.
 */
export type HeroSlide = {
  role: string;
  place: string;
  hours: string;
  pay: string;
  image: string;
};

export const heroSlides: readonly HeroSlide[] = [
  { role: "Auxiliar de cozinha", place: "Centro, Limeira", hours: "17h–23h", pay: "R$ 120 pela diária", image: "/hero-cozinha.jpg" },
  { role: "Barman", place: "Centro, Limeira", hours: "19h–02h", pay: "R$ 150 pela diária", image: "/hero-cozinha.jpg" /* futuro: /hero-bar.jpg */ },
  { role: "Garçom", place: "Zona Sul, Limeira", hours: "18h–00h", pay: "R$ 130 pela diária", image: "/hero-cozinha.jpg" /* futuro: /hero-salao.jpg */ },
  { role: "Apoio de eventos", place: "Cordeirópolis", hours: "Sáb, 15h–23h", pay: "R$ 140 pela diária", image: "/hero-cozinha.jpg" /* futuro: /hero-evento.jpg */ },
  { role: "Atendente de caixa", place: "Iracemápolis", hours: "11h–17h", pay: "R$ 110 pela diária", image: "/hero-cozinha.jpg" /* futuro: /hero-caixa.jpg */ },
];
