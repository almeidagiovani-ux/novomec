# Área logada estilo app (feat/app-shell)

Pedido do Giovani em 12/12/2026: a área logada deve parecer um app, otimizada para celular, com ícones sempre ao lado dos textos. Em 13/12/2026 ele escolheu a paleta **Índigo + coral**, aplicada à área logada e ao site todo. A landing teve só as cores trocadas; o layout não mudou.

## O que mudou

- **Tokens** (`src/app/globals.css`):
  - Fundo #F3F4FA, superfície #FFFFFF e texto #14152E (secundário #545774).
  - Ações em índigo #4338CA, com o suave #EBEAFD e o escuro #3730A3.
  - Coral #B4410E sobre #FFEADF para prazos e contadores.
  - Verde #0F7A4A sobre #E1F5EA só para "confirmado" e "hoje".
  - Destaque escuro #1E1B4B no cartão da próxima ação.
  - Os nomes antigos (`--brand-*`) apontam para os novos tokens. As cores fixas dos CSS Modules foram convertidas para a nova paleta.
- **Fonte:** Plus Jakarta Sans (next/font, pesos 400–800) para interface e títulos. Números usam `tabular-nums`.
- **Navegação** (`src/app/_components/app-nav.tsx`):
  - No celular, uma barra inferior com 5 itens, cada um com ícone e rótulo. O item ativo ganha uma pílula suave atrás do ícone, e os contadores aparecem em coral.
  - A partir de 768px, um trilho lateral de 248px com a marca, o seletor Trabalhar|Contratar, os itens com contador, os Avisos e o cartão do perfil no rodapé.
  - Trabalhar: Início · Vagas · Interesses · Agenda · Perfil.
  - Contratar: Início · Minhas vagas · Conversas · Agenda · Perfil.
  - A troca de modo continua no Perfil (uma conta, um modo). No trilho, o outro modo leva a `/conta/perfil?modo=…`, que já deixa essa opção marcada para salvar.
- **Componentes** (`src/app/_components/ui/`):
  - Switch (`role="switch"` com `aria-checked`) e SwitchLink.
  - SegmentedLinks e o segmentado por rádio.
  - ListRow, Chip, ChipLink, Avatar e SectionTitle.
  - O cartão de vaga fica em `vacancy-card.tsx`.
  - Toques de pelo menos 44px, foco visível e respeito a `prefers-reduced-motion`.
- **Início** (`/conta`):
  - Saudação com avatar de iniciais e sino com contador (o sino fica no topo no celular e ao lado da saudação no computador).
  - Cartão escuro da próxima ação. Com um compromisso pendente, mostra função, local, horário, valor e o chip coral da data.
  - 4 atalhos e "Perto de você" com até 4 vagas da cidade do perfil. Quem contrata vê "Vagas abertas" no lugar.
  - Duas colunas a partir de 1100px.
- **Vagas** (`/vagas`):
  - Busca grande.
  - Chips roláveis com ícone: Hoje, Diária, Vaga fixa e as funções do catálogo.
  - Interruptor "Só em Limeira" e "Mais filtros" no painel recolhível.
  - Cartões novos, com o chip de data verde quando a vaga é hoje.
- **Perfil** (`/conta/perfil`):
  - Cabeçalho com avatar ou foto e o selo "Perfil completo" ou de itens pendentes.
  - Modo segmentado.
  - Funções como chips com nível, mais "Adicionar função".
  - 7 botões de dia da semana, com o horário de cada dia.
  - "Onde você está" com só cidade e bairro, e a nota de cadeado.
  - Privacidade e avisos, Conta (Sair).

## Divergências e lacunas (registradas, não resolvidas aqui)

- **"Disponível hoje":** não existe campo para isso. Como esta etapa não pode criar migração, o switch ficou fora.
- **Coração de salvar vaga:** não existe o recurso de salvar vaga. Não coloquei um botão que não faz nada. "Interesses" continua sendo a forma de acompanhar uma vaga.
- **Endereço pessoal:**
  - O formulário deixou de pedir CEP, rua, número, complemento e UF. A ação de salvar não lê nem altera mais essas colunas, e o perfil não cobra mais "Informar endereço completo".
  - As colunas continuam no banco com os dados antigos. A limpeza (apagar ou anonimizar) fica para o **recorte L**.
  - O endereço do estabelecimento continua sendo pedido, porque é dele que sai o local da vaga.
- **Privacidade e avisos como interruptores:** as preferências que existem hoje não são booleanos simples da conta. As notificações dependem do aparelho e da permissão do navegador (`/avisos`), e o telefone é decidido em cada conversa. Por isso ficaram como linhas com ícone que levam à tela certa, mais uma linha informativa sobre o endereço.
- **Conta:** só aparece "Sair". Baixar meus dados e Excluir conta ainda não existem, então não foram mostrados.
- **Contadores:**
  - Interesses mostra os interesses aguardando retorno.
  - Agenda mostra os compromissos que esperam o aceite da conta (quem trabalha) ou da outra pessoa (quem contrata).
  - Minhas vagas mostra as candidaturas revisáveis, pela mesma regra do PR #4.

## Verificação

- `npx tsc --noEmit`, `npm run lint`, `node --test tests/*.test.ts` (126 testes) e `npm run build`.
- Playwright com Edge em 360, 390, 768, 1280 e 1440 px:
  - Telas: Início, Vagas, Perfil e Agenda (trabalhar); Início, Perfil e Minhas vagas (contratar); e a landing.
  - Em cada tela: um único `h1`, nenhuma rolagem horizontal e axe-core (WCAG 2 A/AA, contraste incluso) sem violações.
- Capturas em `docs/capturas/app-shell/`. No celular a captura é da página inteira, por isso a barra inferior fixa aparece no meio da imagem.
