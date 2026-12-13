/*
 * Estado do carrossel de exemplos da landing (WCAG 2.2.2: pausar, parar,
 * ocultar). Avança sozinho só quando ninguém pausou, o ponteiro não está
 * sobre ele, o foco não está dentro dele e o sistema não pede menos movimento.
 */
export const CAROUSEL_INTERVAL_MS = 6000;

export type CarouselState = {
  index: number;
  count: number;
  /** Pausa explícita: botão Pausar, toque na área ou escolha de um exemplo. Só o botão Retomar desfaz. */
  userPaused: boolean;
  /** A pessoa pediu para rodar mesmo com preferência por menos movimento. */
  userResumed: boolean;
  hovered: boolean;
  focused: boolean;
  reducedMotion: boolean;
};

export type CarouselAction =
  | { type: "tick" }
  | { type: "go"; index: number }
  | { type: "toggle" }
  | { type: "touch" }
  | { type: "hover"; value: boolean }
  | { type: "focus"; value: boolean }
  | { type: "reducedMotion"; value: boolean };

export function initialCarouselState(count: number): CarouselState {
  return { index: 0, count: Math.max(1, count), userPaused: false, userResumed: false, hovered: false, focused: false, reducedMotion: false };
}

export function wrapIndex(index: number, count: number) {
  return ((index % count) + count) % count;
}

/** O que o botão mostra: com menos movimento, fica parado até a pessoa pedir. */
export function isPlaying(state: CarouselState) {
  return !state.userPaused && !(state.reducedMotion && !state.userResumed);
}

export function shouldAutoAdvance(state: CarouselState) {
  return state.count > 1 && isPlaying(state) && !state.hovered && !state.focused;
}

export function carouselReducer(state: CarouselState, action: CarouselAction): CarouselState {
  switch (action.type) {
    case "tick":
      return shouldAutoAdvance(state) ? { ...state, index: wrapIndex(state.index + 1, state.count) } : state;
    case "go":
      // Escolher um exemplo pelas bolinhas (toque ou clique) também pausa:
      // a pessoa quer ler aquele exemplo. Só o botão Retomar volta a rodar.
      return { ...state, index: wrapIndex(action.index, state.count), userPaused: true, userResumed: false };
    case "toggle":
      return isPlaying(state)
        ? { ...state, userPaused: true, userResumed: false }
        : { ...state, userPaused: false, userResumed: true };
    case "touch":
      return { ...state, userPaused: true, userResumed: false };
    case "hover":
      return { ...state, hovered: action.value };
    case "focus":
      return { ...state, focused: action.value };
    case "reducedMotion":
      return { ...state, reducedMotion: action.value };
  }
}
