# Recorte B — entrada, navegação por modo e Início (11/12/2026)

Implementa o §6 e o §6.1 de `docs/RENOVACAO_REV2.md`. Só a prévia local mudou; produção não foi tocada.

## O que mudou

- **Navegação por modo** (`src/domain/app-nav.ts`, `src/app/_components/app-nav.tsx`):
  - Trabalhar: Início · Vagas · Interesses · Compromissos.
  - Contratar: Início · Minhas vagas · Conversas · Compromissos.
  - Até 1023 px é uma barra inferior fixa, com ícone e texto, que respeita a área segura. A partir de 1024 px vira um trilho lateral sticky de 232 px.
  - Usa `aria-current="page"` no item ativo, escolhido pelo prefixo de rota mais específico.
  - Não aparece na landing, em `/entrar`, em `/dev` nem para conta sem modo definido.
  - A navegação só filtra atalhos: cada página continua autorizando no servidor.
- **Cabeçalho autenticado:** sino "Avisos" com contagem de não lidos (até "9+") e rótulo acessível, mais "Minha conta".
- **Início (`/conta`) por próxima ação** (`src/domain/next-action.ts`, `src/server/home-summary.ts`). A prioridade é esta:
  1. Profissional selecionado: "Revisar e confirmar". Nunca diz "confirmado" antes do aceite.
  2. Contratante com candidaturas ativas em vagas abertas: "Revisar candidaturas".
  3. Contratante esperando aceite: "Ver compromissos".
  4. Profissional com interesses ativos: "Ver vagas" e "Acompanhar interesses".
  5. Primeira vaga ou primeira busca.
  6. Estado sem pendência.

  Abaixo do bloco aparecem os próximos turnos confirmados, os interesses recentes (profissional) ou as vagas abertas (contratante), além de "Sua conta" com Editar perfil, Avisos, Conversas ou Publicar vaga, e Sair.
- **Entrada (`/entrar`):** já atendia ao §6 (fieldset/legend, dois rádios nativos e CTA desabilitado até a escolha). Não mudou.
- O redirecionamento para `/conta/perfil` quando o perfil está incompleto foi mantido.

## Testes

- `tests/app-nav.test.ts`: destinos por modo, item ativo, rotas sem navegação, prioridade da próxima ação, plurais e ligação no layout.
- Suíte completa: 98 testes ok. Lint e typecheck limpos.

## Capturas

Em `docs/capturas/renovacao-b/`, prefixos `antes-` e `depois-`, para os dois modos em 360 e 1440 px. Foram geradas por `node scripts/capture-app.mjs <prefixo>` com as contas fictícias da demo local. Todas têm um H1, nenhuma tem rolagem horizontal, e o item ativo da navegação está correto.

Na captura de página inteira em 360 px, a barra inferior fixa aparece no meio da imagem. Isso é efeito do modo "página inteira" do Playwright; no aparelho, ela fica presa ao rodapé da tela.

## Não verificado / pendente

- Leitor de tela e zoom de 200% não foram testados.
- O estado "perfil incompleto" continua levando direto ao formulário, em vez de um bloco no Início.
- Rota `/vagas/nova` sem item de navegação: é ação ("Publicar vaga"), não seção, conforme o plano.
