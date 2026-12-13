# Carrossel de exemplos na hero

Pedido do Giovani em 11/12/2026: a hero passa a alternar 6 vagas ilustrativas com funções diferentes, cada uma com foto e cartão.

## Como funciona

- Dados em `src/app/_lib/hero-slides.ts`: função, local, horário, valor, foto e `position` (object-position no desktop e no celular, por exemplo, para o rosto não ficar atrás do cartão). Fotos em `public/hero-*.jpg` (1536x1024).
- Estado em `src/domain/carousel.ts` (puro, testado em `tests/carousel.test.ts`). Componente cliente pequeno em `src/app/_components/hero-carousel.tsx`; a página continua Server Component.
- Troca com fade de 500 ms a cada 6 s.
- Botão visível **Pausar/Retomar** (WCAG 2.2.2) e 5 indicadores com rótulo "Exemplo N de 6".
- Pausa enquanto o ponteiro está em cima ou o foco de teclado está dentro; um toque pausa até a pessoa tocar em Retomar.
- Com `prefers-reduced-motion: reduce`, fica no primeiro exemplo e só muda pela navegação manual (ou se a pessoa tocar em Retomar).
- `aria-roledescription="carrossel"`; `aria-live="off"` enquanto roda sozinho e `polite` quando parado.
- Só a primeira foto tem `preload` e `fetchPriority="high"`; as outras são `lazy`. Imagens e cartões ficam empilhados, então trocar não desloca o layout (CLS medido: 0,0001 em 1440 e 0 em 360).
- Recorte por foto: cozinha 78%/60%, bar 45%, salão 47%, cozinheiro 68%/62%, caixa 30%, evento 35%. Conferido em 1280 e 390: nenhum rosto fica atrás do cartão.
- Os exemplos continuam marcados "Exemplo ilustrativo" e não são links de vaga.

## Capturas

`docs/capturas/hero-carrossel/`: `slide1-*` e `slide2-*` em 1440 e 360 (troca automática), `carrossel-360.png` (pausado no exemplo 4), `seis-exemplos-1280-390.png` (os 6 exemplos nas duas larguras).

`scripts/verify-local.ps1` agora também confere que só uma imagem da landing tem prioridade alta.
