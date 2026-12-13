/*
 * Exemplos ilustrativos do carrossel da landing. Não são vagas reais e nunca
 * viram link para uma vaga. Para trocar a foto de um exemplo, mude `image` e,
 * se a pessoa estiver em outro ponto da foto, `position` (object-position no
 * desktop e no celular), para o rosto não ficar atrás do cartão.
 * A ordem alterna pessoas para não repetir a mesma em sequência.
 */
export type HeroSlide = {
  role: string;
  place: string;
  hours: string;
  pay: string;
  image: string;
  position: { desktop: string; mobile: string };
};

export const heroSlides: readonly HeroSlide[] = [
  { role: "Auxiliar de cozinha", place: "Centro, Limeira", hours: "17h–23h", pay: "R$ 120 pela diária", image: "/hero-cozinha.jpg", position: { desktop: "78% center", mobile: "60% center" } },
  { role: "Barman", place: "Centro, Limeira", hours: "19h–02h", pay: "R$ 150 pela diária", image: "/hero-bar.jpg", position: { desktop: "45% center", mobile: "45% center" } },
  { role: "Atendente de salão", place: "Zona Sul, Limeira", hours: "18h–00h", pay: "R$ 130 pela diária", image: "/hero-salao.jpg", position: { desktop: "47% center", mobile: "47% center" } },
  { role: "Cozinheiro", place: "Zona Norte, Limeira", hours: "10h–16h", pay: "R$ 160 pela diária", image: "/hero-cozinheiro.jpg", position: { desktop: "68% center", mobile: "62% center" } },
  { role: "Atendente de caixa", place: "Iracemápolis", hours: "11h–17h", pay: "R$ 110 pela diária", image: "/hero-caixa.jpg", position: { desktop: "30% center", mobile: "30% center" } },
  { role: "Apoio de eventos", place: "Cordeirópolis", hours: "Sáb, 15h–23h", pay: "R$ 140 pela diária", image: "/hero-evento.jpg", position: { desktop: "35% center", mobile: "35% center" } },
];
