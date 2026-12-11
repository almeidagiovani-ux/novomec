# Roteiro local — compromisso e cancelamento antes do início

Esta prévia cobre seleção/aceite e cancelamento antes do horário combinado. Use contas e dados fictícios locais. Não testa Google/PKCE, contato/WhatsApp, cancelamento ou ausência depois do início, reabertura da vaga, avaliação ou reputação.

## Ambiente já preparado

- Prévia local: [`http://127.0.0.1:3000`](http://127.0.0.1:3000), sem chave de Maps.
- A fixture atual se chama **QA local · compromisso bilateral fictício**. O comando `seed` imprime a rota de candidaturas criada para o ID aleatório desta execução.
- A fixture foi criada no PostgreSQL local `novomec_demo` com Rui (contratante) e Lia (trabalhadora), vaga fictícia de Garçom, data futura, 18h–23h e R$ 180,00. Não publica rua ou número.
- Para criar cada cenário: `npm run fixture:commitments -- seed`. O script substitui somente uma cópia anterior desta fixture com o mesmo título e imprime a nova rota.
- Para remover a fixture e seus eventos/compromisso ao terminar cada cenário: `npm run fixture:commitments -- clean`. Ele não apaga contas demo nem outras vagas.

## Caminho manual

1. Abra duas sessões locais isoladas (perfis de navegador separados) em `http://127.0.0.1:3000/dev/demo`. Entre como contratante em uma e como trabalhadora na outra.
2. Na sessão do contratante, abra `/vagas/minhas`, encontre a vaga fictícia e escolha **Ver candidaturas** (ou use a rota impressa pelo comando `seed`). Confira função, nível, bairro/cidade e que não aparecem e-mail, telefone ou rua residencial. Selecione **Selecionar e enviar para aceite**.
3. Confira em `/compromissos` que o contratante vê **Aguardando aceite do profissional**, os termos congelados e um evento de seleção.
4. Na sessão da trabalhadora, abra `/vagas/interesses` e depois `/compromissos`. Confira data, intervalo, local (Centro · Limeira), função (Garçom), valor (R$ 180,00) e histórico. Só a conta selecionada pode aceitar; o participante pode também cancelar antes do início.
5. No primeiro cenário, Rui usa **Cancelar antes do início** ainda com o aceite pendente. Confirme a mensagem de sucesso, o evento de cancelamento e o estado cancelado na sessão da Lia após atualizar. Verifique que a vaga não reaparece em vagas abertas e que o histórico diz que não gera reputação. Rode `npm run fixture:commitments -- clean`.
6. Rode `npm run fixture:commitments -- seed` novamente e repita seleção e aceite. No cenário confirmado, faça Lia cancelar antes do início. Confirme que ambas as sessões mostram **Cancelado antes do início**, identificam quem cancelou e mostram o evento; a vaga continua fechada. Limpe novamente com `npm run fixture:commitments -- clean`.
7. O teste automatizado simula a tentativa no instante de início e confirma que nada muda. Não registre falta ou desistência pelo botão; o mecanismo de ocorrências após o início ainda está pendente de decisão.

## Evidência automatizada sem navegador

`npm run verify:commitments` cria outro conjunto temporário no banco demo e remove tudo ao terminar. Percorre as Server Actions por HTTP, testa titularidade, seleção concorrente, aceite e cancelamento pelos participantes corretos, terceiro, início já atingido, duplicata, corrida entre os dois lados, vaga que permanece fechada, termos congelados, privacidade e eventos únicos. Não usa Chromium, Playwright ou Google Maps.

WALL-E é responsável pela revisão visual e por teclado do cancelamento. Já validou seleção e aceite a 360 px e por teclado; esse resultado não substitui a revisão do novo estado de cancelamento.
