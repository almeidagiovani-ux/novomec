# Recorte A — landing e sistema visual (11/12/2026)

Implementa o §4 e o §5 de `docs/RENOVACAO_REV2.md`, aprovado pelo Giovani (R1–R13 com a recomendação). Só a prévia local mudou; produção não foi tocada.

## O que mudou

- `src/app/globals.css`: tokens em camadas (primitivos → semânticos → componentes) no topo. Os nomes antigos `--brand-*` continuam para as telas ainda não migradas. O cabeçalho deixou de ficar verde e translúcido sobre a home; ficou claro em todas as páginas. Gutter de 16 px no celular e botão “Entre agora” com 44 px de altura.
- `src/app/page.tsx` + `src/app/home.module.css` (novo): ordem cabeçalho → hero com exemplo ilustrativo → como funciona (3 passos) → para quem contrata → confiança e limites → FAQ → CTA final → rodapé.
- `src/app/_components/header-access-link.tsx`: link âncora “Como funciona” só na home (escondido abaixo de 700 px).
- `tests/landing-page.test.ts`: reescrito para o novo contrato da landing.
- `scripts/capture-home.mjs` + `playwright` (devDependency, R9): capturas em 360 e 1440 px. Localmente usa o Edge instalado; no CI usa o Chromium do Playwright.
- `src/app/landing.module.css`, `hero-gallery.tsx` e `demo-switcher.tsx` ficaram no repositório sem uso (nada foi apagado). Podem sair num commit de limpeza depois da aprovação.

## Divergências do SSD (para aprovação)

| Tema | SSD | Prévia | Motivo |
|---|---|---|---|
| CTA | Objetivo único “Entre agora”, CTA final repetido | Hero e final com **Ver vagas** (`/vagas`, pública) e **Quero contratar** (`/entrar`); cabeçalho mantém “Entre agora” | Plano Rev. 2 §5. A listagem `/vagas` já é pública. Para voltar ao SSD basta trocar os dois pares por um link “Entre agora”. |
| Marca | Freelancer Limeira | Freela Limeira (mantido como estava no código) | R12 ainda pede a escolha do nome. |
| Confiança | “Compareceu · Pagou · Era como combinado” | “Um combinado claro evita surpresa.” com os limites atuais | Plano §5: o bloco do SSD volta quando o recorte T existir. |
| Stack | Tailwind/shadcn | CSS Modules + tokens; sem dependência nova de UI | R9. Ícones continuam no componente próprio (`icons.tsx`); Lucide fica para quando faltar um ícone. |

## Acessibilidade verificada

Um único H1; sem rolagem horizontal em 360 e 1440 px (script de captura); foco visível em CTAs, links, FAQ e rodapé; alvos de toque ≥ 44 px; FAQ em `<details>` nativo, funciona sem JavaScript. Pares de cor seguem os valores calculados no §4.1 (branco sobre #176B4A 6,48:1; secundário sobre o fundo 5,58:1; âmbar de texto 6,02:1). Texto sobre o verde da faixa de confiança: branco e #D8E3DA. Leitor de tela e zoom de 200% **não** foram testados.

## Capturas

`docs/capturas/renovacao-a/antes-360.png`, `antes-1440.png`, `depois-360.png`, `depois-1440.png`.

## Pendente

- Push para o GitHub depende de credencial do Git nesta máquina (`gh auth login` + `gh auth setup-git`).
- Rotação do segredo Google e saída da pasta do OneDrive (R13): ações do Giovani.
- Recorte B em diante.
