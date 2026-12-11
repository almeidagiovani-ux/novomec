# QA manual — avisos internos

Data: 11/12/2026. A revisão visual, teclado e toque é feita pelo WALL-E; o agente não abre navegador nem gera capturas.

## Prévia e dados fictícios

1. Mantenha a prévia local em [`http://127.0.0.1:3000`](http://127.0.0.1:3000).
2. Confirme a migração local com `npm run db:migrate`.
3. Para uma caixa com dados, prepare a fixture separada com `npm run fixture:notifications -- seed`. Ela usa somente Rui/contratante, Lia/trabalhadora e uma vaga fictícia própria, sem endereço preciso. **Não limpa nem altera a fixture de telefone.**
4. Abra [`/dev/demo`](http://127.0.0.1:3000/dev/demo) em duas sessões independentes: Rui em uma, Lia na outra. Em cada sessão, abra [`/avisos`](http://127.0.0.1:3000/avisos).

## O que conferir

- Rui deve receber avisos genéricos de candidatura, conversa aceita, mensagem recebida e compromisso confirmado.
- Lia deve receber avisos genéricos de solicitação de conversa, mensagem recebida, proposta de compromisso e cancelamento antes do início.
- O corpo da mensagem privada, o título livre da vaga, e-mail, telefone e endereço não devem aparecer na caixa de avisos.
- Navegue só com Tab e Shift+Tab. Use Enter nos links e botões. O estado deve estar escrito como “Não lido” ou “Lido”; a bolinha/cor não pode ser o único indicador.
- Marque um aviso como lido e confirme que só a caixa da conta atual mudou. Depois use “Marcar todos como lidos” e confirme o contador e os estados.
- Depois de marcar individualmente por teclado, confirme que o foco vai para o link contextual daquele mesmo cartão; depois de marcar todos, confirme que o foco vai para o status persistente da lista. Não deve haver deslocamento de foco ao abrir ou recarregar a página.
- Confira vazio, erro seguro, foco visível e ausência de rolagem horizontal em tela estreita. As rotas de candidatura, conversa e compromisso que o aviso abre continuam autenticadas.

## Repetir ou remover a fixture

- Para semear de novo, limpe primeiro a fixture de avisos e depois execute o seed: `npm run fixture:notifications -- clean` e `npm run fixture:notifications -- seed`.
- A limpeza apaga somente a vaga com título exato desta fixture e seus registros dependentes, incluindo avisos ligados a esses eventos. Não limpa outras vagas, contatos declarados nem a fixture telefônica (`aa566a13-cc57-485c-9c25-e5919c14bcdc` / `59dd1f68-a45e-472e-add7-b2b8fad62e18`).
- Para verificar estado vazio após a limpeza, confirme que não houve outras ações de demonstração desde então; avisos de outras candidaturas, conversas ou compromissos permanecem.

## Resultado do reteste de foco — 11/12/2026

O WALL-E confirmou que abrir `/avisos` não captura foco. Com teclado, Enter na leitura individual move o foco para “Ver compromisso” no cartão correspondente; Enter em “Marcar todos como lidos” move para o status de confirmação e zera o contador. Em viewport de 360 px não houve overflow. A caixa da Lia mantém 3 avisos fictícios não lidos para uma revisão separada; não execute a limpeza da fixture para repetir apenas o foco.

## Escopo e limite

Este recorte cobre somente avisos internos persistidos, leitura pelo destinatário e deduplicação por evento. Não há Web Push, e-mail, SMS, WhatsApp, conteúdo de mensagem no aviso, alteração no compromisso/candidatura causada pela leitura ou publicação externa.
